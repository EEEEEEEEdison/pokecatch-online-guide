import {hasDays,confirmDay,spentId,marker,cursors} from './ugSeedDays.mjs';
import { computed, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef, toRaw, watch } from 'vue';
import { summarize } from './ugSeedRange.mjs';
import { useGuestCycle } from './ugSeedUiCycle.mjs';
import { matchesSeed } from './ugSeedRules.mjs';
import { collectChangedScreen, collectWave, confirmTrip, correctBays, correctScreen, correctionFor, readWave, refreshBays, seedDay, startSeedDay, waveInput } from './ugSeedUi.mjs';

// Dispatch state lives only on this page. Leave a spent-import marker, never
// seeds, results or member indexes, so a reload cannot replay a stale export.
export const spentKey = 'pokecatch-guide:ug-seed-spent';
const sessions = new WeakMap();

export function useSeedWave(props) {
  const state = shallowRef(null), rows = shallowRef([]), draws = ref([]);
  const history = shallowRef([]), range = shallowRef(null);
  const progress = shallowRef(null), error = ref(''), blocked = ref('');
  const running = ref(false), editing = ref(false);
  // All day cursors, confirmations and in-memory snapshots share this WeakMap key.
  const seed = computed(() => toRaw(props.seed ?? props.box?.undergroundSeed));
  const filling = computed(() => state.value?.pending.length && rows.value.length === state.value.pending.length);
  function input() {
    const source = seed.value;
    // Only beginDay + bindDay associate an approved paired seed with this revision.
    // Never promote a progress-shaped property from an ordinary imported object.
    const cursor = cursors.get(source);
    const reviewed = cursor?.grant && cursor.revision === props.revision;
    return {
      box: toRaw(props.box), seed: source, revision: props.revision,
      ...(reviewed && {progress:source.progress, priorGuests:source.priorGuests}),
      initialTrips: toRaw(props.initialTrips),
      night: props.night, friendship: props.friendship
    };
  }
  let controller, timer, estimate;
  function stopEstimate(keepFinished = false) {
    if (keepFinished && range.value?.finished) return;
    const old = estimate;
    estimate = null;
    range.value = null;
    old?.abort();
  }
  function resumeEstimate() {
    if (!range.value && valid()) estimateDay();
  }
  const cycle = useGuestCycle(props, { state, rows, valid, stopEstimate, resumeEstimate });
  const visibleRange = computed(() => cycle.switching.value >= 0 ? null : range.value);
  // The forecast needs the proposed rows, but the player should see the
  // proposal only with its final totals. The last progress tick precedes them.
  const calculation = computed(() => {
    if (running.value) return { stage:'wave', progress:progress.value };
    if (!rows.value.length || filling.value || cycle.switching.value >= 0 ||
        range.value?.finished || range.value?.failed) return null;
    if (cycle.phase.value === 'loading') return { stage:'guests' };
    if (state.value.sent + rows.value.length === state.value.limit) return null;
    return { stage:'day', progress:{ done:range.value?.done ?? 0, total:state.value.samples } };
  });
  async function estimateDay() {
    stopEstimate();
    const request = input();
    const projected = rows.value.slice(state.value.pending.length)
      .reduce((s,row)=>confirmTrip(request.seed,s,row),state.value);
    if (projected.sent === state.value.limit) return;
    const job = estimate = new AbortController();
    range.value = {done:0,total:state.value.samples};
    try {
      const result = await props.runWave({...request, initialTrips:undefined, forecastState:projected,
        signal:job.signal, onProgress:update=>{if(estimate===job) range.value=update;}});
      if (estimate===job && valid()) {
        const remaining = state.value.limit - projected.sent;
        const paths = result.paths.filter(p => p.count === remaining);
        range.value = {...result,paths,finished:true};
      }
    } catch {
      if (estimate===job) range.value = {failed:true};
    } finally {
      if (estimate===job) estimate = null;
    }
  }
  function cancel() {
    cycle.clear();
    stopEstimate();
    const old = controller;
    controller = null;
    running.value = false;
    progress.value = null;
    old?.abort();
  }
  function pause(reason) {
    cancel();
    blocked.value = reason;
    rows.value = [];
    editing.value = false;
  }
  let committing=false;
  function valid() {
    if (blocked.value || !state.value) return false;
    if (!matchesSeed(seed.value)) pause('IMPORT');
    else if (seed.value.day !== seedDay()) pause('EXPIRED');
    else {
      try {
        const spent = localStorage.getItem(spentKey) === spentId(seed.value,props.revision);
        if(cursors.has(seed.value)&&!hasDays(props.revision))pause('STALE');
        if (spent && (state.value.sent === seed.value.sent || sessions.get(seed.value)?.state !== state.value)) pause('STALE');
      } catch { pause('STORAGE'); }
    }
    return !blocked.value;
  }
  function reset() {
    cancel();
    error.value = blocked.value = '';
    editing.value = false;
    state.value = null;
    history.value = [];
    rows.value = [];
    draws.value = [];
    const current = input();
    if (current.box?.undergroundSeed && current.seed !== toRaw(current.box.undergroundSeed)) return pause('IMPORT');
    try {
      const initial = startSeedDay(current);
      const session = sessions.get(current.seed);
      state.value = session?.revision === current.revision ? session.state : initial;
      if (!valid()) return;
      if (session?.revision === current.revision) history.value = session.history;
      if (state.value.pending.length) {
        rows.value = session.confirmed;
        draws.value = refreshBays(state.value);
        estimateDay();
      }
    } catch (e) { pause(e.message === 'EXPIRED' ? 'EXPIRED' : 'IMPORT'); }
  }
  function remember() {
    if (state.value.sent > seed.value.sent || correctionFor(seed.value,state.value.shown)) sessions.set(seed.value, {
      revision: props.revision, state: state.value, history: history.value, confirmed: rows.value.slice(0, state.value.pending.length)
    });
  }
  function markSpent() {
    try { localStorage.setItem(spentKey, spentId(seed.value,props.revision)); }
    catch { pause('STORAGE'); return false; }
    return true;
  }
  async function persist(next,kind) {
    committing=true;
    const current=seed.value;
    try {
      await confirmDay(current,props.revision,next,kind);
      return current===seed.value&&!blocked.value;
    } catch(e) {
      pause(e.message==='STALE'?'STALE':'STORAGE');
      return false;
    } finally { committing=false; }
  }
  async function mismatch() {
    if(committing)return;
    if(hasDays(props.revision)&&state.value&&!await persist(state.value,'mismatch'))return;
    if (markSpent()) {
      sessions.delete(seed.value);
      pause('STALE');
    }
  }
  function discardProposal() {
    cancel();
    error.value = '';
    if (!state.value || blocked.value) return;
    if (!state.value.pending.length) rows.value = [];
  }

  async function calculate() {
    if (editing.value || !valid() || running.value || state.value.pending.length || state.value.sent >= state.value.limit) return;
    if (!props.runWave) return;
    cycle.clear();
    stopEstimate();
    const job = controller = new AbortController();
    const request = input();
    running.value = true;
    rows.value = [];
    error.value = '';
    try {
      const args = waveInput(request, state.value, job.signal, ({ done, total }) => {
        if (controller === job && Number.isInteger(done) && Number.isInteger(total) && total > 0 && done >= 0 && done <= total)
          progress.value = { done, total };
      });
      const response = await props.runWave(args);
      if (controller !== job || !valid()) return;
      try {
        rows.value = readWave(request, state.value, response);
        cycle.begin(request, response.trips);
      }
      catch (e) {
        error.value = ['EMPTY', 'LIMIT', 'OCCUPIED', 'GUEST'].includes(e.message) ? e.message : 'MISMATCH';
      }
    } catch (e) {
      // A worker error can contain raw request data. Never surface it verbatim.
      if (controller === job) error.value = e.message === 'DAY_LIMIT' ? 'LIMIT' :
        e.message === 'NO_SEED_TEAM' ? 'EMPTY' : 'FAILED';
    } finally {
      if (controller === job) {
        running.value = false;
        progress.value = null;
        controller = null;
      }
    }
  }
  async function sendWave(count) {
    if (committing || editing.value || !valid() || calculation.value || cycle.switching.value >= 0 || state.value.pending.length ||
      !Number.isInteger(count) || count<1 || count>rows.value.length) return;
    const selected = rows.value.slice(0,count);
    const next = selected.reduce((s,row)=>confirmTrip(seed.value,s,row),state.value);
    if(hasDays(props.revision)&&!await persist(next,'send'))return;
    if (!markSpent()) return;
    const partial = count < rows.value.length;
    cycle.clear();
    state.value = next;
    rows.value = selected;
    draws.value = refreshBays(next);
    remember();
    if (partial) estimateDay();
    else resumeEstimate();
  }
  let savedDraws;
  function editBays(mode='refill') {
    if (committing || editing.value || !valid()) return;
    const {pending,shown,last,sent,limit}=state.value;
    if (sent >= limit || (mode==='refill' && (!last || pending.length)) ||
        (mode==='idle' && pending.length===shown.length) || (mode==='returned' && !pending.length)) return;
    savedDraws=draws.value;
    discardProposal();
    editing.value=mode;
    draws.value=mode==='returned' ? shown.map(()=>'') : [...shown];
  }
  function stopEditing() {
    if (!editing.value || committing) return;
    editing.value=false;
    error.value='';
    draws.value=savedDraws;
    if (filling.value) resumeEstimate();
  }
  async function collect() {
    if (committing || !valid() || (!filling.value && !editing.value)) return;
    const mode=editing.value;
    const collecting=!mode || mode==='returned';
    const current=state.value;
    try {
      const next=mode==='idle' ? correctScreen(seed.value,current,draws.value) :
        mode==='returned' ? collectChangedScreen(seed.value,current,draws.value) :
        mode==='refill' ? correctBays(current,draws.value) : collectWave(current,draws.value);
      if (collecting && hasDays(props.revision) && !await persist(next,'collect')) return;
      state.value=next;
    } catch { error.value = 'DRAW'; return; }
    stopEstimate();
    if (collecting) history.value = [...history.value,summarize(rows.value)];
    editing.value = false;
    error.value = '';
    if (filling.value) {
      draws.value=refreshBays(state.value);
      remember();
      return estimateDay();
    }
    rows.value = [];
    remember();
    if (state.value.sent < state.value.limit) return calculate();
  }

  watch([() => props.box, () => props.revision, seed], reset);
  watch([() => props.night, () => props.friendship, () => !!props.runWave], () => {
    discardProposal();
    if (filling.value && !editing.value && !blocked.value) estimateDay();
  });
  function storage(event) {
    if (event.key === spentKey || event.key === marker || event.key === null) valid();
  }
  onMounted(() => {
    reset();
    timer = window.setInterval(valid, 30000);
    window.addEventListener('focus', valid);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', valid);
  });
  onDeactivated(discardProposal);
  onBeforeUnmount(() => {
    cancel();
    window.clearInterval(timer);
    window.removeEventListener('focus', valid);
    window.removeEventListener('storage', storage);
    document.removeEventListener('visibilitychange', valid);
  });
  return { state, seed, rows, draws, filling, editing, calculation, error, blocked,
    calculate, cancel:discardProposal, mismatch, sendWave, editBays, stopEditing, collect, history, range:visibleRange, cycle };
}
