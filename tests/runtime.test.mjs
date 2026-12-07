import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../pokecatch-catch-compass.user.js', import.meta.url), 'utf8');
// Execute the shipped state machine with an isolated game, clock and storage.
const core = source.slice(source.indexOf('  // ---------- Read-only handle'), source.indexOf('  // ---------- Pokémon names,'));
const tick = source.slice(source.indexOf('  function tick(force)'), source.indexOf('  const start ='));
const acquisitionText = source.slice(source.indexOf('  function zoneStateText('), source.indexOf('  const monCell ='));

function game({ queueMode = false, overlap = false, stored = {}, more = () => ({}) } = {}) {
  const values = new Map(Object.entries({
    'cc-lang': '"zh"', 'cc-picks': '[529]', 'cc-auto': String(!queueMode),
    'cc-qauto': String(queueMode), 'cc-queue': JSON.stringify(queueMode || overlap ? [{ id: 529, reg: 'unova' }] : []),
    'cc-extraMin': '2', 'cc-extraMax': '2', ...stored,
  }));
  const calls = [], timers = new Map(), frames = [];
  let timerId = 0;
  const adv = { chapter: 0, unlocked: 2, node: 0, nodes: [{ type: 'wild', name: 'Cave', bg: 'cave' }], paused: false, capture: { on: true }, loops: [2], badges: ['Maître Unys'] };
  const state = { adv, mons: [], dex: {}, buffs: {}, roam: { at: { 641: { ch: 1, until: Date.now() + 600000 } }, caught: [] } };
  const dust = { kind: 'route', name: 'Cave', bg: 'cave', wild: 2, species: [1] };
  const day = { kind: 'route', name: 'White Forest', bg: 'forest', day: true, wild: 2, species: [333] };
  let phase = 'day';
  const ns = {
    EVOLUTIONS: {}, ENCOUNTERS: {}, HABITATS: {}, FORMS: { baseOf: id => id },
    Game: {
      S: state, time: () => Date.now(), now: () => Date.now(), inDex: id => !!state.dex[id] && state.mons.some(m => m.id === id), save: () => calls.push(['save']),
      groupOf: reg => reg, withWallet: (_group, fn) => fn(), homeKey: reg => reg, tierOf: () => ({ key: 'normal' }), caughtHere: () => false,
    },
    App: { current: 'adventure' }, CatchUp: { held: false, pending: false, busy: false },
    TabLock: { lost: false, mine() { return !this.lost; } },
    STORY: {
      CHAPTERS: [{ steps: [dust] }, { steps: [{ ...dust }] }, { steps: [day] }],
      REGIONS: [{ key: 'unova' }], regionOf: () => ({ key: 'unova' }), routeBand: () => [5, 10],
    },
    Adventure: {
      zonePool: node => (node.species || [1]).map(id => ({ id, on: true, pct: 10 })),
      toggleLoop: ch => { adv.loops = adv.loops.includes(ch) ? adv.loops.filter(c => c !== ch) : [...adv.loops, ch]; },
      isLooping: ch => adv.loops.includes(ch),
      loopKey: ch => { const c = ns.STORY.CHAPTERS[ch]; return c?.league ? c.reg && c.reg !== 'kanto' ? 'L:' + c.reg : 'L' : ch; },
      // The chapter call the map's buttons make: a fresh run of that chapter (building one leaves any zone)
      setChapter: ch => { calls.push(['set', ch]); adv.chapter = ch; adv.nodes = adv.nodes.map(n => ({ ...n })); adv.node = 0; adv.zone = null; return true; },
    },
    DAYTIME: { phase: () => ({ key: phase }) }, WEATHER: { current: () => 'sun' },
    CONFIG: { BUFF_BERRIES: {}, ROAMING: { GROUPS: [{ ids: [641, 642], unlock: 'Maître Unys', regions: ['unova'] }, { ids: [243], unlock: 'Maître Johto', regions: ['johto'] }], CATCH: 0.04, MIN_LEVEL: 100 },
    PHENOMENA: { REGIONS: ['unova'], CHANCE: [0.05, 0.1], ITEM: 0.2, KINDS: {
      dust: { bg: ['cave'], pool: { 529: 5, 530: 1, local: 79, evolved: 15 } },
      grass: { bg: ['forest'], pool: { 531: 5, 587: 5, local: 75, evolved: 15 } },
    } } },
    ...more(),
    Screens: { adventure: {
      restartChapter: ch => { calls.push(['restart', ch]); adv.nodes = adv.nodes.map(n => ({ ...n })); adv.node = 0; },
      goChapter: ch => { calls.push(['go', ch]); adv.chapter = ch; adv.nodes = [{ type: 'wild', bg: 'cave', name: 'Cave' }]; adv.node = 0; adv.zone = null; },
    } },
  };
  const document = { hidden: false, title: 'Game', addEventListener() {}, getElementById: () => null };
  const ctx = vm.createContext({
    ns, document, navigator: { language: 'zh-CN' }, console, location: { reload: () => calls.push(['reload']) },
    window: {}, frames,
    localStorage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  vm.runInContext(`${core}
    const rawName = id => String(id), syncControls = () => {};
    const render = () => frames.push(status);
    showToast = () => {};
    ${tick}
    ${acquisitionText}
    Object.freeze(ns);
    checkCatch();
  `, ctx);
  const run = code => vm.runInContext(code, ctx);
  const fire = () => { const next = timers.entries().next().value; assert.ok(next, 'expected scheduled move'); timers.delete(next[0]); next[1].fn(); };
  const catchMon = (id, reg = 'unova') => { state.mons.push({ id, reg }); (state.dex[id] ||= { regs: {} }).regs[reg] = true; };
  return { run, fire, calls, timers, frames, adv, state, ns, document, values, catchMon,
    phase: value => { phase = value; }, roamerFree: value => { state.roam.caught = value ? [] : [641]; } };
}

for (const queueMode of [false, true]) {
  const mode = queueMode ? 'queue' : 'chapter';
  test(`${mode}: empty run replays after a bounded random wait`, () => {
    const g = game({ queueMode }); g.run('tick()');
    const delay = [...g.timers.values()][0].ms;
    assert.ok(delay >= 1500 && delay <= 4000);
    g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  });
  test(`${mode}: game already paused does not schedule`, () => {
    const g = game({ queueMode }); g.adv.paused = true; g.run('tick()');
    assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /游戏已暂停/);
  });
  for (const [name, change] of [
    ['pause', g => { g.adv.paused = true; }],
    ['hidden tab', g => { g.document.hidden = true; }],
    ['catch-up', g => { g.ns.CatchUp.busy = true; }],
    ['new run', g => { g.adv.nodes = [...g.adv.nodes]; }],
    ['special adventure', g => { g.adv.event = {}; }],
    ['automation off', g => { g.run('auto = false; qauto = false'); }],
    ['lost game lock', g => { g.ns.TabLock.lost = true; }],
  ]) test(`${mode}: ${name} during delay cancels the move`, () => {
    const g = game({ queueMode }); g.run('tick()'); change(g); g.fire(); assert.deepEqual(g.calls, []);
  });
}
for (const queueMode of [false, true]) test(`${queueMode ? 'queue' : 'chapter'}: on another screen the replay uses the chapter call and the screen stays`, () => {
  const g = game({ queueMode }); g.ns.App.current = 'dex'; g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['set', 0]]); assert.equal(g.ns.App.current, 'dex');
});

test('chapter: cleared picks cannot replay through a stale callback', () => {
  const g = game(); g.run('tick(); picks.clear()'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: auto capture disabled during delay prevents replay', () => {
  const g = game({ queueMode: true }); g.run('tick()'); g.adv.capture.on = false; g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: deleted destination is rechecked before switching', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 1; g.adv.unlocked = 2;
  g.ns.STORY.CHAPTERS[1].steps = []; g.run('tick(); queue = []'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: newest chapter that starts advancing is not abandoned', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 2; g.run('tick()'); g.adv.node = 1; g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: newly added target protects the current run', () => {
  const g = game({ queueMode: true });
  g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }];
  g.run('tick(); queue.push({id: 1, reg: "unova"})'); g.fire(); assert.deepEqual(g.calls, []);
});
test('queue: saving edits cancels the outstanding timer', () => {
  const g = game({ queueMode: true }); g.run('tick(); queue = []; saveQueue()'); assert.equal(g.timers.size, 0);
});
test('chapter: overlapping queued target still stops immediately on capture', () => {
  const g = game({ overlap: true }); g.run('tick()'); g.catchMon(529);
  // Exercise capture between the 700 ms watcher ticks and the actual move.
  g.fire(); assert.equal(g.run('auto'), false); assert.deepEqual(g.calls, []);
  assert.equal(g.values.get('cc-auto'), 'false'); assert.match(g.run('notice'), /已关闭自动重玩/);
});
test('queue: captured target does not execute its old replay', () => {
  const g = game({ queueMode: true }); g.run('tick()'); g.catchMon(529); g.fire();
  assert.deepEqual(g.calls, []); assert.equal(g.run('qauto'), true);
});
test('a historical registration in another region does not stop the current chapter hunt', () => {
  const g = game(); g.run('queue = [{id:529,reg:"kanto"}]; checkCatch()'); g.state.dex[529] = { regs: { kanto: true } };
  g.run('checkCatch()'); assert.equal(g.run('auto'), true);
});
test('chapter: empty-run guard stays visible and blocks background handoff', () => {
  const g = game(); g.run('emptyRuns = 100; tick()'); g.fire(); g.run('tick(); tick(); onHide()');
  assert.equal(g.run('pausedByGuard'), true); assert.match(g.frames.at(-1), /已暂停自动重玩/);
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-loopsBackup'), false);
});
for (const queueMode of [false, true]) test(`background: paused game keeps user loops (${queueMode})`, () => {
  const g = game({ queueMode }); g.adv.paused = true; g.run('onHide()'); assert.deepEqual(g.adv.loops, [2]);
});
test('background: disabled auto capture does not hand off queue hunting', () => {
  const g = game({ queueMode: true }); g.adv.capture.on = false; g.run('onHide()'); assert.deepEqual(g.adv.loops, [2]);
});
test('background: active hunt still hands off and preserves original loops', () => {
  const g = game(); g.run('tick(); onHide()');
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]); assert.equal(g.timers.size, 0);
});

// Item replay in chapter 0, whose route is marked with items; this run has item steps 2 and 4, then three more steps.
// The game fixture plays exactly 2 extra steps, so the replay point is step 6.
function itemGame(stored = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-itemAuto': 'true', ...stored } });
  g.ns.STORY.CHAPTERS[0].steps[0].item = true;
  g.adv.nodes = ['wild', 'item', 'wild', 'item', 'wild', 'wild', 'wild'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  return g;
}
test('items: replays only once the run passes its last item step plus the extra steps, after a bounded random wait', () => {
  const g = itemGame(); g.adv.node = 3; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 5; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 6; g.run('tick()');
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: the extra range is rolled once per run, and a zero range replays right after the last item step', () => {
  const none = itemGame({ 'cc-extraMin': '0', 'cc-extraMax': '0' }); none.adv.node = 4; none.run('tick()');
  assert.equal(none.timers.size, 1); none.fire(); assert.deepEqual(none.calls, [['restart', 0]]);
  const g = itemGame({ 'cc-extraMin': '1', 'cc-extraMax': '3' }); g.run('Math.random = () => .99');
  g.adv.node = 4; g.run('tick()'); assert.match(g.frames.at(-1), /第 7 步之后重玩/);
  g.run('Math.random = () => 0'); g.adv.node = 6; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 7; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: an item on the final step still waits for the extra steps after it', () => {
  const g = itemGame(); g.adv.nodes = ['wild', 'wild', 'item'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  g.adv.node = 3; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 5; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: changing the extra range cancels a pending replay and recomputes the run in progress', () => {
  const g = itemGame({ 'cc-extraMin': '0', 'cc-extraMax': '0' }); g.adv.node = 4; g.run('tick()');
  assert.equal(g.timers.size, 1);
  g.run('setExtra(2, 2)');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 6 步之后重玩/);
  assert.deepEqual([g.values.get('cc-extraMin'), g.values.get('cc-extraMax')], ['2', '2']);
  g.run('setExtra(0, 0)'); assert.equal(g.timers.size, 1);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: runs without an item step replay right away, whatever the extra range, until ten in a row pause that chapter', () => {
  const g = itemGame({ 'cc-extraMin': '5', 'cc-extraMax': '5' }); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }];
  g.run('tick()'); const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.equal(g.calls.length, 1);
  for (let i = 2; i < 10; i++) { g.run('tick()'); g.fire(); assert.equal(g.calls.length, i); }
  g.run('tick()'); g.fire(); assert.equal(g.calls.length, 9);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /连续 10 轮都没有道具点/);
  g.ns.STORY.CHAPTERS[1].steps[0].item = true; g.adv.chapter = 1; g.adv.nodes = [...g.adv.nodes];
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
});
test('items: no replay or background handoff where no route can hold an item step now', () => {
  for (const setup of [
    g => { g.adv.chapter = 1; },
    g => { g.ns.STORY.CHAPTERS[2].steps[0].item = true; g.adv.chapter = 2; g.phase('night'); },
    g => { g.ns.STORY.CHAPTERS[0].league = true; },
  ]) {
    const g = itemGame(); g.adv.node = 6; setup(g); g.run('tick(); onHide()');
    assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /本章路线没有道具点/); assert.deepEqual(g.adv.loops, [2]);
  }
  const day = itemGame(); day.adv.node = 6; day.ns.STORY.CHAPTERS[2].steps[0].item = true; day.adv.chapter = 2;
  day.run('tick()'); assert.equal(day.timers.size, 1);
});
test('items: a caught chapter target leaves item replay running and names only the catch', () => {
  const g = itemGame(); g.adv.node = 6; g.run('tick()'); g.catchMon(529); g.fire();
  assert.equal(g.run('itemAuto'), true); assert.equal(g.values.get('cc-itemAuto'), 'true');
  assert.equal(g.run('notice'), '抓到了529！'); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('background: item replay hands its chapter to the game loop', () => {
  const g = itemGame(); g.run('onHide()');
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]);
});
// Step replay in chapter 0 after step 3, targets or not; with the fixture's 2 extra steps the replay point is step 5
function stepGame(stored = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-stepAuto': 'true', 'cc-stepAt': '3', ...stored } });
  g.adv.nodes = Array.from({ length: 8 }, () => ({ type: 'wild', name: 'Cave', bg: 'cave' }));
  return g;
}
test('steps: replays once the run passes the set step plus the extra steps, without any target', () => {
  const g = stepGame({ 'cc-picks': '[]' }); g.adv.node = 4; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 5 步之后重玩/);
  g.adv.node = 5; g.run('tick()');
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('steps: a new step applies to the run in progress, and a saved pair of switches keeps the step one over targets', () => {
  const g = stepGame(); g.adv.node = 4; g.run('tick()'); assert.equal(g.timers.size, 0);
  g.run('setStepAt(1)'); assert.equal(g.values.get('cc-stepAt'), '1'); assert.equal(g.timers.size, 1);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
  g.run('setStepAt(0)'); assert.equal(g.run('stepAt'), 1);
  const both = game({ stored: { 'cc-auto': 'true', 'cc-stepAuto': 'true' } });
  assert.equal(both.run('autoMode()'), 'steps'); assert.equal(both.run('auto'), false);
});
test('day-only route and its phenomena are unavailable at night, without dropping conditions or how often they come', () => {
  const g = game(); g.phase('night');
  const spot = id => `spotIndex('unova').get(${id}).find(s=>s.ch===2)`;
  for (const id of [333, 531]) {
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).on`), false);
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).when.has('day')`), true);
    assert.equal(g.run(`${spot(id)}.on`), false);
    assert.equal(g.run(`spotRate(${spot(id)})`), 0);
  }
  // The Pokédex shows the rate each gives by day
  const night = [333, 531].map(id => g.run(`shownRate(${spot(id)})`));
  assert.ok(night.every(r => r > 0));
  g.run('queue = [{id:333,reg:"unova"}]'); assert.equal(g.run('queuePlan().pick'), null);
  g.phase('day'); assert.equal(g.run('chapterSpecies(2).find(s=>s.id===333).on'), true);
  assert.equal(g.run('queuePlan().pick.ch'), 2);
  assert.deepEqual([333, 531].map(id => g.run(`spotRate(${spot(id)})`)), night);
});
test('night-only route keeps its original route-band index', () => {
  const g = game(); const seen = [];
  g.ns.STORY.CHAPTERS[2].steps.push({ kind: 'route', name: 'Night', night: true, wild: 1, species: [25] });
  g.ns.STORY.routeBand = (ch, index, count) => { seen.push([ch, index, count]); return [5, 10]; };
  assert.equal(g.run('chapterSpecies(2).find(s=>s.id===25).on'), false);
  assert.deepEqual(seen, [[2, 0, 2], [2, 1, 2]]);
  g.phase('night'); assert.equal(g.run('chapterSpecies(2).find(s=>s.id===25).on'), true);
});
test('free roaming encounter overrides both regular and phenomenon targets', () => {
  const g = game(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', phenom: 'dust', roamer: 641 }];
  assert.equal(g.run('runInfo(new Set([529,1])).last'), -1);
  assert.equal(g.run('runInfo(new Set([641])).last'), 0);
  g.roamerFree(false); assert.equal(g.run('runInfo(new Set([529])).last'), 0);
});
test('item phenomena remain non-targets; ordinary wild phenomena remain targets', () => {
  const g = game(); g.adv.nodes = [{ type: 'item', phenom: 'dust', bg: 'cave', name: 'Cave' }];
  assert.equal(g.run('runInfo(picks).last'), -1);
  g.adv.nodes[0].type = 'wild'; assert.equal(g.run('runInfo(picks).last'), 0);
  g.run('tick()'); assert.equal(g.timers.size, 0);
});

// Roamers are queue entries: queue order sets priority, and a catch moves on to the next entry
const roamQueue = (ids = [641, 529]) => game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(ids.map(id => ({ id, reg: 'unova' }))) } });
const roamNode = { type: 'wild', name: 'Cave', bg: 'cave', roamer: 641 };
test('queue roamer: goes to its chapter after a bounded wait', () => {
  const g = roamQueue(); g.run('tick()'); assert.match(g.frames.at(-1), /正在抓641/);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: in its chapter, replays only after its step plus the extra steps', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.adv.nodes = [{ ...roamNode }, { type: 'wild', name: 'Cave', bg: 'cave' }];
  g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 2; g.run('tick()'); assert.equal(g.timers.size, 0);   // 2 extra steps: step 3 is the replay point
  g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
test('queue roamer: a run built before it moved still plays its encounter first', () => {
  const g = roamQueue(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }, { ...roamNode }];
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.equal(g.run('queuePlan().pick.ch'), 0);
  g.adv.node = 2; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: holds while the game moves it and drops a follow made stale by a move', () => {
  const g = roamQueue(); g.state.roam.at[641].until = Date.now() - 1;
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /正在换地方/);
  g.state.roam.at[641] = { ch: 1, until: Date.now() + 60000 }; g.run('tick()');
  g.state.roam.at[641] = { ch: 2, until: Date.now() + 60000 }; g.fire(); assert.deepEqual(g.calls, []);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});
test('queue roamer: one the game has not placed lets the next entry go first', () => {
  const g = roamQueue(); delete g.state.roam.at[641];
  assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue roamer: its catch moves straight on to the next entry', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.run('tick()');
  g.state.roam.caught.push(641); g.catchMon(641); g.run('checkCatch()');
  assert.match(g.run('notice'), /抓到了641！队列还剩 1 只/);
  assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue roamer: hunted with the game auto capture off, which never stops roamer throws', () => {
  const g = roamQueue(); g.adv.capture.on = false; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: runs that never meet it hand over to the next entry until it moves', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.adv.node = 3;
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 5);
  g.calls.length = 0; g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, []);
  assert.equal(g.run('queuePlan().pick.id'), 529);
  g.state.roam.at[641] = { ch: 0, until: Date.now() + 120000 };
  assert.equal(g.run('queuePlan().pick.id'), 641); assert.equal(g.run('queuePlan().pick.ch'), 0);
});
test('queue roamer: added anywhere, it belongs to its own region', () => {
  const g = game(); g.ns.STORY.regionOf = () => ({ key: 'kanto' });
  assert.equal(g.run('queueReg(243)'), 'johto'); assert.equal(g.run('queueReg(529)'), 'kanto');
  g.run('queue = [{ id: 243, reg: queueReg(243) }]'); assert.equal(g.run('queuePlan().pick'), null);
});
test('a roaming lock saved by v2.5 becomes the first queue entry with the queue on', () => {
  const g = game({ stored: { 'cc-roamLock': '641', 'cc-roamFrom': '0', 'cc-roamReturn': 'null' } });
  assert.equal(g.run('queue[0].id'), 641); assert.equal(g.run('qauto'), true);
  assert.equal(g.values.has('cc-roamLock'), false); assert.equal(g.values.get('cc-qauto'), 'true');
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('queue roamer: background hands its chapter to the game loop', () => {
  const g = roamQueue(); g.adv.chapter = 1; g.run('onHide()');
  assert.deepEqual(g.adv.loops, [1]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]);
});

const ordinaryNode = { type: 'wild', name: 'Cave', bg: 'cave', species: [1] };
for (const capture of [false, true]) test(`mixed queue: replay point respects capture eligibility (${capture})`, () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.capture.on = capture;
  g.adv.nodes = [{ ...roamNode }, { type: 'heal' }, { type: 'heal' }, { ...ordinaryNode }, { type: 'heal' }, { type: 'heal' }];
  g.adv.node = 3; g.run('tick()');
  if (capture) {
    assert.equal(g.timers.size, 0);
    g.adv.node = 6; g.run('tick()');
  }
  g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
test('mixed queue: enabling capture during delay protects a later ordinary target', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.capture.on = false;
  g.adv.nodes = [{ ...roamNode }, { type: 'heal' }, { type: 'heal' }, { ...ordinaryNode }];
  g.adv.node = 3; g.run('tick()'); g.adv.capture.on = true; g.fire();
  assert.deepEqual(g.calls, []);
});
test('mixed queue: a missing roamer hands off despite ordinary targets in every run', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) {
    g.run('tick(); tick()'); assert.equal(g.timers.size, 0);
    g.adv.node = 3; g.run('tick(); tick()'); g.fire();
  }
  assert.deepEqual(g.calls, Array.from({ length: 5 }, () => ['restart', 1]));
  g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 5);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓1 ·/);
  g.fire(); assert.equal(g.calls.length, 6);
});
test('mixed queue: catching an incidental target does not reset roamer misses', () => {
  const g = roamQueue([641, 1, 529]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.catchMon(1); g.run('checkCatch(); tick()'); g.fire();
  assert.equal(g.calls.length, 5);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓529 ·/);
});
test('mixed queue: seeing the priority target resets only its consecutive misses', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.adv.nodes = [{ ...roamNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  g.adv.nodes = [{ ...ordinaryNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 7); assert.equal(g.run('queuePlan().pick.id'), 641);
});
test('queue: a newly selected target does not inherit the previous target misses', () => {
  const g = roamQueue([641, 642, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  g.state.roam.at[642] = { ch: 1, until: Date.now() + 600000 };
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  delete g.state.roam.at[641];
  g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 6); assert.equal(g.run('queuePlan().pick.id'), 642);
});
test('queue: misses in the previous chapter do not skip a roamer new location', () => {
  const g = roamQueue([641, 1]); g.adv.chapter = 1; g.adv.nodes = [{ ...ordinaryNode }];
  for (let i = 0; i < 5; i++) { g.adv.node = 3; g.run('tick()'); g.fire(); }
  g.state.roam.at[641] = { ch: 0, until: Date.now() + 600000 };
  g.adv.chapter = 0; g.adv.nodes = [{ ...ordinaryNode }]; g.adv.node = 3; g.run('tick()'); g.fire();
  assert.deepEqual(g.calls.at(-1), ['restart', 0]); assert.equal(g.run('queuePlan().pick.id'), 641);
});
test('queue: incidental ordinary targets do not shorten the phenomenon-only guard', () => {
  const g = roamQueue([529, 1]); g.adv.nodes = [{ ...ordinaryNode }];
  g.ns.STORY.CHAPTERS[1].steps = [];
  for (let i = 0; i < 100; i++) { g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 100);
  g.run('tick()'); g.adv.node = 3; g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 100);
  g.run('tick()'); assert.match(g.frames.at(-1), /正在抓1 ·/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 0]);
});

// Regions: kanto holds chapters 0 and 1, johto chapter 2 (the newest); hoenn is not open
function regionGame(queue, stored = {}) {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(queue), ...stored } });
  Object.assign(g.ns.STORY, {
    regionOf: ch => ({ key: ch === 2 ? 'johto' : 'kanto' }),
    REGIONS: [{ key: 'kanto' }, { key: 'johto' }, { key: 'hoenn' }],
    regionUnlocked: reg => reg !== 'hoenn',
  });
  g.adv.chapter = 2;
  return g;
}
test('queue: travels to another region in queue order, skipping one not open, then back to the newest chapter', () => {
  const g = regionGame([{ id: 999, reg: 'hoenn' }, { id: 1, reg: 'kanto' }]);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
  g.catchMon(1, 'kanto'); g.run('checkCatch(); lastSwitch = 0; tick()');
  assert.match(g.frames.at(-1), /推最新章节中/);
  g.fire(); assert.deepEqual(g.calls, [['go', 0], ['go', 2]]);
});
test('queue: returning to the newest chapter never bypasses departure into an unopened region', () => {
  for (const screen of ['adventure', 'shop']) {
    const g = regionGame([]); g.adv.chapter = 0; g.adv.unlocked = 3; g.ns.App.current = screen;
    g.ns.STORY.CHAPTERS.push({ steps: [] });
    g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
    g.run('tick()'); g.fire();
    assert.deepEqual(g.calls, [[screen === 'adventure' ? 'go' : 'set', 2]]);
    g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  }
});
test('queue: the return destination is rechecked if region access changes during the delay', () => {
  const g = regionGame([]); g.adv.chapter = 0;
  g.run('tick()'); g.ns.STORY.regionUnlocked = reg => reg === 'kanto'; g.fire();
  assert.deepEqual(g.calls, []);
});
test('queue: an unopened next region does not remove the current frontier run protection', () => {
  const g = regionGame([{ id: 1, reg: 'kanto' }]); g.adv.unlocked = 3; g.adv.node = 1;
  g.ns.STORY.CHAPTERS.push({ steps: [] });
  g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
  g.run('tick()'); assert.equal(g.timers.size, 0);
  g.adv.nodes = [...g.adv.nodes]; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
});
test('queue: a Pokémon found only in another open region is queued for that region', () => {
  const g = regionGame([]); g.adv.chapter = 0;
  assert.equal(g.run('queueReg(333)'), 'johto');
  assert.equal(g.run('queueReg(1)'), 'kanto');
  assert.equal(g.run('queueReg(4242)'), 'kanto');
});
test('queue roamer: hunted in its own region from another one', () => {
  const g = regionGame([{ id: 243, reg: 'johto' }]); g.adv.chapter = 0; g.adv.badges.push('Maître Johto');
  g.state.roam.at[243] = { ch: 2, until: Date.now() + 600000 };
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});
test('queue: the newest chapter finishes the run in progress, then the next run leaves at any step', () => {
  const g = game({ queueMode: true }); g.adv.chapter = 2; g.adv.node = 1;
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /这一轮打完再去抓529/);
  g.adv.nodes = [{ type: 'wild', name: 'White Forest', bg: 'forest' }]; g.adv.node = 0;
  g.run('tick()'); g.adv.node = 1; g.fire(); assert.deepEqual(g.calls, [['go', 0]]);
});

// Chapter choice: zonePool gives each step's shares through `rates`
const rateGame = (queue) => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(queue.map(id => ({ id, reg: 'unova' }))) } });
  g.ns.Adventure.zonePool = node => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, on: true, pct }));
  return g;
};
test('queue: of several chapters, goes where the target comes most often per battle played', () => {
  const g = rateGame([25]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Long', bg: 'grass', wild: 4, trainers: 2, rates: { 10: 1 } }, { kind: 'route', name: 'Late', bg: 'grass', wild: 1, rates: { 25: 0.2 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'Early', bg: 'grass', wild: 1, rates: { 25: 0.2 } }];
  assert.equal(g.run('queuePlan().pick.ch'), 1);
});
test('queue: a chapter that also gives later entries wins only while the first keeps half its best rate', () => {
  const g = rateGame([25, 26]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', bg: 'grass', wild: 2, rates: { 25: 0.2 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', bg: 'grass', wild: 2, rates: { 25: 0.15, 26: 0.5 } }];
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  g.ns.STORY.CHAPTERS[1].steps[0].rates = { 25: 0.05, 26: 0.9 }; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 0);
});
test('queue sorting: groups destinations, keeps ties stable and preserves waiting and closed-region entries', () => {
  const entries = [
    { id: 20, reg: 'kanto' }, { id: 30, reg: 'johto' }, { id: 10, reg: 'kanto' },
    { id: 31, reg: 'johto' }, { id: 11, reg: 'kanto' }, { id: 99, reg: 'hoenn' },
    { id: 12, reg: 'kanto' }, { id: 40, reg: 'johto' }, { id: 21, reg: 'kanto' },
  ];
  const g = regionGame(entries);
  g.ns.STORY.CHAPTERS.forEach((c, ch) => { c.steps = [{ kind: 'route', name: `Area ${ch}`, wild: 2,
    rates: ch === 0 ? { 10: 0.3, 11: 0.3, 12: 0 } : ch === 1 ? { 20: 0.5, 21: 0.5 } : { 30: 0.5, 31: 0.5 } }]; });
  g.ns.Adventure.zonePool = node => Object.entries(node.rates || {}).map(([id, pct]) => ({ id: +id, pct, on: pct > 0, when: pct ? [] : ['rain'] }));
  g.catchMon(40, 'johto');
  g.run('sortQueue()');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [30, 31, 10, 11, 12, 20, 21, 99, 40].map(id => entries.find(e => e.id === id)));
  assert.equal(g.run('queuePlan().pick.id'), 30);
  const saved = g.values.get('cc-queue'); g.run('sortQueue()'); assert.equal(g.values.get('cc-queue'), saved);
});
test('queue sorting: shares a worthwhile chapter without grouping a target into a much worse source', () => {
  const g = rateGame([25, 27, 26, 28]); g.adv.chapter = 2;
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', wild: 2, rates: { 25: 0.2, 27: 0.5 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', wild: 2, rates: { 25: 0.15, 26: 0.5, 28: 0.3 } }];
  g.ns.STORY.CHAPTERS[2].steps = [];
  g.run('sortQueue()');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [27, 25, 26, 28]);
  g.ns.STORY.CHAPTERS[1].steps[0].rates[25] = 0.01;
  g.run('queue = [25, 27, 26, 28].map(id => ({id, reg:"unova"})); spotCache.stamp = ""; sortQueue()');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [25, 27, 26, 28]);
});
test('queue sorting: current-chapter roamer stays with local targets and cancels stale travel without enabling automation', () => {
  const g = rateGame([25, 26, 641]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'A', wild: 2, rates: { 25: 0.4 } }];
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'B', wild: 2, rates: { 26: 0.4 } }];
  g.ns.STORY.CHAPTERS[2].steps = [];
  g.adv.chapter = 1; g.run('tick()'); assert.equal(g.timers.size, 1);
  g.run('qauto = false; sortQueue()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('qauto'), false);
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [26, 641, 25]);
  g.run('qauto = true; tick()'); assert.equal(g.run('queuePlan().pick.id'), 26);
  assert.deepEqual(g.calls, []);
});

test('Pokédex: an evolved-away base form remains huntable despite its historic capture record', () => {
  const g = rateGame([25]);
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Cave', wild: 2, rates: { 25: 1 } }];
  g.state.dex[25] = { regs: { unova: true } }; g.catchMon(26);
  g.run('checkCatch(); tick()'); assert.equal(g.run('queuePlan().pick.id'), 25);
  assert.equal(g.timers.size, 1);
  g.catchMon(25); g.run('checkCatch()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('pendingQueue().length'), 0);
  g.state.mons = g.state.mons.filter(m => m.id !== 25);
  assert.equal(g.run('pendingQueue()[0].id'), 25);
});
test('Pokédex: current ownership in another region satisfies the queue without recapturing', () => {
  const g = regionGame([{ id: 1, reg: 'kanto' }]);
  g.catchMon(1, 'johto');
  assert.equal(g.run('pendingQueue().length'), 0);
  assert.equal(g.run('regCaught(1, "kanto")'), false);
});
function dexGame() {
  const g = regionGame([]); g.adv.chapter = 0;
  g.ns.STORY.REGIONS[0].dex = [1, 151]; g.ns.STORY.REGIONS[1].dex = [152, 386]; g.ns.STORY.REGIONS[2].dex = [387, 649];
  g.ns.Game.DEX = { 1: {}, 2: {}, 3: {}, 7: {}, 243: {}, 333: {}, 387: {} };
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }');
  g.state.dex[1] = { regs: { kanto: true } }; g.catchMon(2, 'kanto');
  g.ns.Adventure.zonePool = node => node.name === 'Cave' ? [{ id: 1, on: true, pct: 0.5 }, { id: 7, on: false, pct: 0, when: ['rain'] }] : [{ id: 333, on: true, pct: 1 }];
  return g;
}
test('Pokédex: scope and status filters include lost forms but exclude owned and unopened regions from the missing view', () => {
  const g = dexGame(); g.run('dexScope = "current"; dexFilter = "missing"');
  assert.deepEqual(Array.from(g.run('dexEntries().map(r => r.id)')), [1, 3, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter="lost"; dexEntries().map(r => r.id)')), [1]);
  assert.deepEqual(Array.from(g.run('dexFilter="never"; dexEntries().map(r => r.id)')), [3, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter="owned"; dexEntries().map(r => r.id)')), [2]);
  assert.deepEqual(Array.from(g.run('dexScope="open"; dexFilter="missing"; dexEntries().map(r => r.id)')), [1, 3, 7, 243, 333]);
  assert.deepEqual(Array.from(g.run('dexScope="johto"; dexEntries().map(r => r.id)')), [243, 333]);
});
test('Pokédex: the default view is the complete national Pokédex, owned entries included but never queued', () => {
  const g = dexGame();
  assert.deepEqual(Array.from(g.run('[dexScope, dexFilter, dexQuery, dexType, dexForms]')), ['national', 'all', '', 'all', false]);
  assert.deepEqual(Array.from(g.run('dexEntries().map(r => r.id)')), [1, 2, 3, 7, 243, 333, 387]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => [1, 2, 3].includes(r.id)).map(r => [r.id, r.owned, r.registered, r.mon.id, r.add]))')),
    [[1, false, true, 1, 1], [2, true, true, 2, null], [3, false, false, 3, null]]);
  assert.deepEqual(Array.from(g.run('dexFilter = "owned"; dexEntries().map(r => r.id)')), [2]);
  assert.deepEqual(Array.from(g.run('dexFilter = "missing"; dexEntries().map(r => r.id)')), [1, 3, 7, 243, 333, 387]);
  assert.deepEqual(Array.from(g.run('dexFilter = "lost"; dexEntries().map(r => r.id)')), [1]);
  assert.deepEqual(Array.from(g.run('dexFilter = "never"; dexEntries().map(r => r.id)')), [3, 7, 243, 333, 387]);
  // A caught source species is listed as owned, and bulk addition from the full view leaves it out
  g.catchMon(1, 'kanto'); g.run('dexFilter = "all"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().filter(r => r.id === 1).map(r => [r.owned, r.add]))')), [[true, null]]);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 2);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 7, reg: 'kanto' }, { id: 333, reg: 'johto' }]);
});
test('Pokédex: an unopened region can be browsed but its sources are never queued', () => {
  const g = dexGame(); g.adv.unlocked = 3;
  g.ns.STORY.CHAPTERS.push({ steps: [{ kind: 'route', name: 'Hoenn', wild: 2, species: [387] }] });
  g.ns.STORY.regionOf = ch => ({ key: ch === 3 ? 'hoenn' : ch === 2 ? 'johto' : 'kanto' });
  const zonePool = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (node, ...rest) => node.name === 'Hoenn' ? [{ id: 387, on: true, pct: 1 }] : zonePool(node, ...rest);
  g.run('dexScope = "hoenn"; dexFilter = "missing"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.huntable, r.add]))')), [[387, false, null]]);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 0);
  g.run('dexScope = "national"');
  assert.equal(g.run('dexEntries().find(r => r.id === 387).add'), null);
  assert.equal(g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))'), 3);
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [1, 7, 333]);
  assert.equal(g.run('queue.some(e => e.reg === "hoenn")'), false);
});
test('Pokédex: a numeric search finds that exact number; other text searches names and keys within the status filter', () => {
  const g = dexGame();
  g.run(`NS = { ...NS, POKEDEX: NS.POKEDEX.map(m => ({ ...m, ...{ 1: { name: 'Bulbasaur', key: 'bulbasaur' },
    2: { name: 'Ivysaur', key: 'ivysaur' }, 7: { name: 'Squirtle', key: 'squirtle' }, 243: { name: 'Raikou', key: 'raikou' } }[m.id] })) }`);
  const ids = query => Array.from(g.run(`dexQuery = ${JSON.stringify(query)}; dexEntries().map(r => r.id)`));
  assert.deepEqual(ids('3'), [3]);
  assert.deepEqual(ids('#333'), [333]);
  assert.deepEqual(ids('38'), []);
  assert.deepEqual(ids('Raik'), [243]);
  assert.deepEqual(ids('squirt'), [7]);
  assert.deepEqual(ids('saur'), [1, 2]);
  g.run('dexFilter = "owned"'); assert.deepEqual(ids('saur'), [2]);
  g.run('dexFilter = "missing"'); assert.deepEqual(ids('saur'), [1]);
  g.run('dexFilter = "all"'); assert.equal(ids('').length, 7);
});
test('Pokédex: type filter and the forms switch narrow the list; a form follows its base species into a region', () => {
  const g = dexGame();
  const types = { 1: ['grass', 'poison'], 2: ['grass', 'poison'], 3: ['grass', 'poison'], 7: ['water'], 243: ['electric'], 333: ['normal', 'flying'], 387: ['grass'], 10001: ['grass', 'poison'], 10002: ['grass', 'ground'] };
  g.ns.Game.DEX[10001] = {}; g.ns.Game.DEX[10002] = {};
  g.ns.FORMS.baseOf = id => ({ 10001: 3, 10002: 387 })[id] ?? id;
  g.run(`NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id, types: ${JSON.stringify(types)}[id] })) }`);
  const ids = () => Array.from(g.run('dexEntries().map(r => r.id)')).sort((a, b) => a - b);
  assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387]);
  g.run('dexType = "water"'); assert.deepEqual(ids(), [7]);
  g.run('dexType = "grass"'); assert.deepEqual(ids(), [1, 2, 3, 387]);
  g.run('dexFilter = "missing"'); assert.deepEqual(ids(), [1, 3, 387]);
  g.run('dexForms = true'); assert.deepEqual(ids(), [1, 3, 387, 10001, 10002]);
  g.run('dexScope = "current"'); assert.deepEqual(ids(), [1, 3, 10001]);
  g.run('dexForms = false'); assert.deepEqual(ids(), [1, 3]);
  g.run('dexScope = "hoenn"; dexForms = true; dexType = "ground"'); assert.deepEqual(ids(), [10002]);
  g.run('dexType = "all"; dexFilter = "all"; dexScope = "national"'); assert.deepEqual(ids(), [1, 2, 3, 7, 243, 333, 387, 10001, 10002]);
});
test('Pokédex: bulk addition sorts the queue by place, includes waiting sources and skips unavailable methods', () => {
  const g = dexGame(); g.run('dexScope="open"; dexFilter="missing"; enqueue([333])');
  g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))');
  // Kanto, where you are, comes first; Squirtle waits for rain in the same chapter
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 1, reg: 'kanto' }, { id: 7, reg: 'kanto' }, { id: 333, reg: 'johto' }]);
  assert.equal(g.run('enqueue([1, 7, 333])'), 0);
  assert.equal(g.run('queuePlan().pick.id'), 1);
  g.catchMon(1, 'kanto'); assert.equal(g.run('queuePlan().pick.id'), 333);
  g.catchMon(333, 'johto'); assert.equal(g.run('queuePlan().pick'), null);
  assert.deepEqual(Array.from(g.run('pendingQueue().map(e => e.id)')), [7]);
});
test('Pokédex: use the game ownership result for Pokémon outside the box and never re-hunt a caught roamer', () => {
  const g = dexGame(); g.run('dexScope="open"; dexFilter="missing"');
  const inDex = g.ns.Game.inDex; g.ns.Game.inDex = id => id === 1 || inDex(id); // e.g. daycare, underground or pending trade
  g.adv.badges.push('Maître Johto'); g.state.roam.caught.push(243);
  assert.equal(g.run('dexEntries().some(r => r.id===1)'), false);
  assert.deepEqual(JSON.parse(g.run('dexFilter="all"; JSON.stringify(dexEntries().filter(r => r.id===1).map(r => [r.owned, r.add]))')), [[true, null]]);
  assert.equal(g.run('dexFilter="missing"; dexEntries().find(r => r.id===243).huntable'), false);
  g.run('enqueue([243])'); assert.equal(g.run('pendingQueue().length'), 0);
});
test('Pokédex: during a separated expedition a species held only on the other side counts as missing where the queue hunts it', () => {
  const g = dexGame(), G = g.ns.Game; g.adv.chapter = 2; g.run('dexScope = "open"');
  // The game's split until Johto's league: what was caught before stays on the Kanto side, as its collection returns it
  g.state.link = { from: 'kanto', to: 'johto', side: 'to' };
  G.groupOf = (reg) => (reg === 'johto' ? 'to' : 'from');
  G.collection = (reg) => g.state.mons.filter((m) => G.groupOf(m.reg) === G.groupOf(reg));
  const row = (id) => JSON.parse(g.run(`JSON.stringify(dexEntries().filter(r => r.id === ${id}).map(r => [r.owned, r.apart, r.lost, r.add]))`));
  // Held only in Kanto and met in Johto: missing there, so it is queued and hunted, and not caught on the chapter
  g.catchMon(333, 'kanto');
  assert.deepEqual(row(333), [[false, true, false, 333]]);
  assert.equal(g.run('caughtHere(333)'), false);
  assert.equal(g.run('enqueue([333])'), 1); assert.equal(g.run('queuePlan().pick.id'), 333);
  // Caught in Johto, the entry is done (the sides are read again after 300 ms)
  g.catchMon(333, 'johto'); g.run('sideHeld.at = 0');
  assert.equal(g.run('pendingQueue().length'), 0); assert.deepEqual(row(333), [[true, false, false, null]]);
  // The side is the one of the region the queue hunts it in: Bulbasaur, held only in Johto, is hunted in Kanto
  g.catchMon(1, 'johto'); g.run('sideHeld.at = 0');
  assert.deepEqual(row(1), [[false, true, false, 1]]);
  // Without an expedition every Pokémon counts
  g.state.link = null;
  assert.deepEqual(row(1), [[true, false, false, null]]);
});
// Caterpie (10) -> Metapod (11, Lv 7) -> Butterfree (12, Lv 10); Pichu (172) -> Pikachu (25) -> Raichu (26) need items.
// Kanto's cave gives Caterpie, a rare wild Metapod and Pikachu; Pichu comes only from Johto.
function evoGame() {
  const g = dexGame(); g.run('dexScope = "open"; dexFilter = "missing"');
  g.ns.Game.DEX = { 10: {}, 11: {}, 12: {}, 25: {}, 26: {}, 172: {} };
  g.ns.Game.PREVO = {
    11: { from: 10, to: 11, level: 7 }, 12: { from: 11, to: 12, level: 10 },
    25: { from: 172, to: 25, item: 'soothe-bell' }, 26: { from: 25, to: 26, item: 'thunder-stone' },
  };
  g.ns.Adventure.zonePool = node => node.name === 'Cave'
    ? [{ id: 10, on: true, pct: 0.6 }, { id: 11, on: true, pct: 0.05 }, { id: 25, on: true, pct: 0.3 }]
    : [{ id: 172, on: true, pct: 0.2 }];
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }; spotCache.stamp = ""');
  return g;
}
test('Pokédex: level-up forms queue their lowest huntable form; item forms only when they have no source', () => {
  const g = evoGame();
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.add]))')), [[10, 10], [11, 10], [12, 10], [25, 25], [26, 25], [172, 172]]);
  g.run('enqueue(dexEntries().filter(r => r.add != null && !r.queued).map(r => r.add))');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [10, 25, 172]);
  // The lower form stays queued: evolving it away makes the queue catch another
  g.catchMon(10, 'kanto'); assert.equal(g.run('queuePlan().pick.id'), 25);
  g.state.mons = g.state.mons.filter(m => m.id !== 10); g.catchMon(11, 'kanto');
  assert.equal(g.run('queuePlan().pick.id'), 10);
});
test('queue: adding takes the lower form an entry evolves from, keeps catchable item forms, and sorts by place', () => {
  const g = evoGame(); g.catchMon(12, 'kanto');
  // Metapod levels up from Caterpie; Raichu has no source, so it takes Pikachu, which keeps its own over Pichu's item
  assert.equal(g.run('enqueue([172, 11, 26, 25])'), 3);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 10, reg: 'kanto' }, { id: 25, reg: 'kanto' }, { id: 172, reg: 'johto' }]);
  // A caught form is queued as itself, after the pending ones
  assert.equal(g.run('enqueue([12])'), 1);
  assert.equal(g.run('queue.at(-1).id'), 12);
});

test('queue: names the waiting entry due next from the game weather forecast', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 60, reg: 'unova' }]) } });
  const next = (Math.floor(Date.now() / 3600e3) + 1) * 3600e3;
  g.ns.Adventure.zonePool = node => (node.name === 'Cave' ? [{ id: 60, on: false, when: ['rain'], pct: 0.1 }] : []);
  g.ns.WEATHER.hours = () => [{ at: next - 3600e3, key: 'sun' }, { at: next, key: 'rain' }];
  g.run('tick()'); assert.match(g.frames.at(-1), /60预计 (明天 )?\d\d:00 起能抓/);
});
test('queue: the first chapter stays day until it is cleared, so a night entry there gets no time', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 43, reg: 'unova' }]) } });
  const hour = d => d.getHours();
  Object.assign(g.ns.DAYTIME, { PHASES: [{ key: 'morning', from: 8 }, { key: 'day', from: 10 }, { key: 'night', from: 20 }],
    indexAt: d => (hour(d) >= 20 || hour(d) < 8 ? 2 : hour(d) >= 10 ? 1 : 0) });
  g.ns.Adventure.zonePool = node => (node.name === 'Cave' ? [{ id: 43, on: false, when: ['night'], pct: 0.2 }] : []);
  g.ns.STORY.CHAPTERS[0].day = true; g.adv.unlocked = 0;
  assert.equal(g.run('soonest(queuePlan())'), null);
  g.adv.unlocked = 1;
  assert.equal(g.run('soonest(queuePlan()).id'), 43);
  g.ns.DAYTIME.forced = 'day'; g.run('nextCache.stamp = ""');
  assert.equal(g.run('soonest(queuePlan())'), null);
});
test('a low-tide room is out until low tide', () => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id: 363, reg: 'unova' }]) } });
  let low = false; g.ns.STORY.lowTide = () => low;
  g.ns.STORY.CHAPTERS[1].steps = [{ kind: 'route', name: 'Ice Room', bg: 'ice', tide: 'low', wild: 2, species: [363] }];
  assert.equal(g.run('chapterSpecies(1).find(s=>s.id===363).when.has("tide-low")'), true);
  assert.equal(g.run('queuePlan().pick'), null);
  low = true; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
});

// Fixed encounters sit on chapter 1's path, after its cave route
const fixedGame = (id, step) => {
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify([{ id, reg: 'unova' }]) } });
  g.adv.chapter = 2; g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id, ...step });
  return g;
};
test('queue fixed encounter: hunted while its time holds; items it costs and catches it wants first wait without a forecast', () => {
  const g = fixedGame(442, { night: true, needs: 'soul', needN: 108, caught: [92], once: 'spiritomb' });
  let souls = 37; g.ns.Game.itemCount = k => (k === 'soul' ? souls : 0);
  assert.equal(g.run('queuePlan().pick'), null);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(spotIndex("unova").get(442)[0].req)')), [{ item: 'soul', have: 37, need: 108 }, { caught: [92], have: 0, need: 1 }]);
  assert.equal(g.run('soonest(queuePlan())'), null);
  souls = 108; g.state.dex[92] = { regs: {} }; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick'), null); assert.equal(g.run('[...spotIndex("unova").get(442)[0].when].join()'), 'night');
  g.phase('night'); g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
  // The run holds it after the cave: replay only once the run passes it and the extra steps
  g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }, { type: 'static', id: 442 }, { type: 'trainer' }, { type: 'trainer' }, { type: 'trainer' }];
  g.adv.node = 3; g.run('lastSwitch = 0; tick()'); assert.equal(g.timers.size, 0);
  g.adv.node = 4; g.run('tick()'); g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 1]);
  g.adv.gifts = { spiritomb: true }; g.catchMon(442); g.adv.node = 2; g.run('spotCache.stamp = ""');
  assert.equal(g.run('spotIndex("unova").has(442)'), false);
});
test('fixed encounter: a spirit battle and a shiny one-off are never sources or targets', () => {
  const g = fixedGame(105, { spirit: true, reward: { choices: [104] } });
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Lake', id: 130, shiny: true, once: 'red-gyarados' });
  assert.equal(g.run('spotIndex("unova").has(105) || spotIndex("unova").has(130)'), false);
  assert.equal(g.run('chapterSpecies(1).some(s => s.id === 105 || s.id === 130)'), false);
  assert.deepEqual(Array.from(g.run('poolOfNode({ type: "static", id: 105, spirit: true }, 1)')), []);
});
test('queue fixed encounter: its weather comes from its own climate, and its chance per run lengthens the miss guard', () => {
  const g = fixedGame(47904, { climate: { storm: 3 }, skies: ['storm'], chance: 0.25 });
  g.ns.WEATHER.current = node => (node.climate?.storm ? 'storm' : 'sun');
  assert.equal(g.run('queuePlan().pick.chance'), 0.25);
  assert.equal(g.run('chapterSpecies(1).find(s => s.id === 47904).on'), true);
  g.adv.chapter = 1; g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave', species: [1] }];
  for (let i = 0; i < 17; i++) { g.run('tick()'); g.fire(); }
  assert.equal(g.calls.length, 17); assert.equal(g.run('skipUntil.size'), 0);
  g.run('tick()'); g.fire();
  assert.equal(g.calls.length, 17); assert.equal(g.run('skipUntil.size'), 1);
});

for (const condition of ['night', 'weather', 'prerequisite']) {
  for (const queueMode of [false, true]) test(`generated fixed encounter: ${condition} ending does not abandon the pending fight (${queueMode ? 'queue' : 'chapter'})`, () => {
    const step = condition === 'night' ? { night: true } : condition === 'weather' ? { skies: ['rain'] } : { needs: 'soul', needN: 108 };
    const g = fixedGame(442, step);
    let weather = 'rain', souls = 108;
    g.ns.WEATHER.current = () => weather; g.ns.Game.itemCount = () => souls; g.phase('night');
    g.adv.chapter = 1;
    g.adv.nodes = [{ type: 'trainer' }, { type: 'trainer' }, { type: 'trainer' }, { type: 'static', id: 442 }, { type: 'trainer' }];
    g.adv.node = 2;
    g.run('queue.push({ id: 333, reg: "unova" }); picks = new Set([442])');
    if (!queueMode) g.run('qauto = false; auto = true');
    assert.equal(g.run('queuePlan().pick.id'), 442);
    g.phase('day'); weather = 'sun'; souls = 0;
    assert.equal(g.run('chapterSpecies(1).find(s => s.id === 442)?.on'), true);
    assert.equal(g.run('spotIndex("unova").get(442).some(s => s.ch === 1 && s.on)'), true);
    assert.equal(g.run('queuePlan().pick.id'), 442);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), true);
    g.run('tick()'); assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
    g.adv.node = 3;
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), true);
    g.run('tick()'); assert.equal(g.timers.size, 0);
    g.adv.node = 4;
    assert.equal(g.run('chapterSpecies(1).some(s => s.id === 442 && s.on)'), false);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), false);
    assert.notEqual(g.run('queuePlan().pick?.id'), 442);
  });
  test(`generated fixed encounter: a new run drops the expired ${condition} source`, () => {
    const g = fixedGame(442, condition === 'night' ? { night: true } : condition === 'weather' ? { skies: ['rain'] } : { needs: 'soul', needN: 108 });
    g.ns.Game.itemCount = () => 0; g.ns.WEATHER.current = () => 'sun';
    g.adv.chapter = 1; g.adv.nodes = [{ type: 'static', id: 442 }];
    assert.equal(g.run('queuePlan().pick.id'), 442);
    g.adv.nodes = [{ type: 'trainer' }]; // Only the generated run changes, not its chapter or node index.
    assert.equal(g.run('chapterSpecies(1).some(s => s.id === 442 && s.on)'), false);
    assert.equal(g.run('queueTargetsIn(queuePlan(), 1).has(442)'), false);
    assert.equal(g.run('queuePlan().pick'), null);
  });
}
test('generated fixed encounter: special adventures, spirits and shiny battles do not create hunt sources', () => {
  for (const special of [null, 'event', 'zone', 'league', 'tower']) {
    const g = fixedGame(442, { night: true }); g.adv.chapter = 1;
    g.adv.nodes = [{ type: 'static', id: 105, spirit: true }, { type: 'static', id: 130, shiny: true }];
    if (special) { g.adv[special] = {}; g.adv.nodes.push({ type: 'static', id: 442 }); }
    assert.equal(g.run('chapterSpecies(1).some(s => [105, 130, 442].includes(s.id) && s.on)'), false);
    assert.equal(g.run('queuePlan().pick'), null);
  }
});
test('fixed encounter: requirements use the destination split wallet and restore the active wallet', () => {
  const g = regionGame([{ id: 442, reg: 'kanto' }]);
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id: 442, needs: 'soul', needN: 108 });
  const wallets = { mainland: { soul: 37 }, islands: { soul: 108 } };
  g.state.items = wallets.islands;
  const reads = [];
  g.ns.Game.groupOf = reg => reg === 'kanto' ? 'mainland' : 'islands';
  g.ns.Game.withWallet = (group, fn) => {
    const active = g.state.items; g.state.items = wallets[group];
    try { return fn(); } finally { g.state.items = active; }
  };
  g.ns.Game.itemCount = item => { reads.push(g.state.items); return g.state.items[item] || 0; };
  assert.equal(g.run('queuePlan().pick'), null);
  assert.equal(g.run('spotIndex("kanto").get(442)[0].req[0].have'), 37);
  assert.ok(reads.length > 0); assert.ok(reads.every(wallet => wallet === wallets.mainland));
  assert.strictEqual(g.state.items, wallets.islands);
  wallets.mainland.soul = 108; wallets.islands.soul = 0; g.run('spotCache.stamp = ""');
  assert.equal(g.run('queuePlan().pick.ch'), 1);
  assert.strictEqual(g.state.items, wallets.islands);
  assert.deepEqual(wallets, { mainland: { soul: 108 }, islands: { soul: 0 } });
  assert.deepEqual(g.calls, []);
});

// Legend zones: 144 alone, 386 with a weekly form. The fight call builds a zone record the game keeps while it
// repeats the zone; a chapter call leaves it.
function zoneGame(ids, { state = 'open', foe = null } = {}) {
  const zones = { 144: { id: 144, zone: 'Seafoam', region: 'unova', level: 50 }, 386: { id: 386, zone: 'Birth Island', region: 'unova', level: 80, forms: [386, 38601] } };
  const lz = { state, foe };
  const g = game({ queueMode: true, stored: { 'cc-queue': JSON.stringify(ids.map(id => ({ id, reg: 'unova' }))) }, more: () => ({ LegendZones: {
    zoneOf: id => Object.values(zones).find(z => z.id === id || z.forms?.includes(id)), get: id => zones[id],
    state: () => lz.state, foe: z => (z.forms ? lz.foe ?? z.id : z.id), moon: () => 'wax',
    whenText: () => 'Opens at night', progress: () => ({ text: 'Catch every Ice-type Pokémon', have: 1, need: 4 }),
  } }) });
  const enter = kind => id => {
    g.calls.push([kind, id]);
    if (lz.state !== 'open') return false;
    g.adv.zone = { id, foe: g.ns.LegendZones.foe(zones[id]), level: zones[id].level, back: g.adv.chapter };
    g.adv.nodes = [{ type: 'wild', way: true }, { type: 'static', id: g.adv.zone.foe, zone: id }]; g.adv.node = 0;
    return true;
  };
  g.ns.Screens.adventure.goZone = enter('zone'); g.ns.Adventure.startZone = enter('startZone');
  g.adv.chapter = 2;
  return Object.assign(g, { lz, lose: () => { g.adv.nodes = [...g.adv.nodes]; g.run('tick()'); } });
}
test('queue legend zone: goes in through the fight call only while the game calls it open', () => {
  for (const state of ['locked', 'closed', 'sealed']) {
    const g = zoneGame([144], { state }); g.run('tick()');
    assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
    // Only a time window opens by itself; an inscription or a condition waits for you
    assert.equal(g.run('soonest(queuePlan())?.id ?? null'), state === 'closed' ? 144 : null);
  }
  for (const screen of ['adventure', 'dex']) {
    const g = zoneGame([144]); g.ns.App.current = screen;
    g.run('tick()'); assert.match(g.frames.at(-1), /去传说区域抓144/);
    g.fire(); assert.deepEqual(g.calls, [[screen === 'adventure' ? 'zone' : 'startZone', 144]]);
    g.run('tick()'); assert.match(g.frames.at(-1), /游戏会一直重打到抓到144/); assert.equal(g.timers.size, 0);
  }
});
test('queue legend zone: five lost runs in a row go back to the chapter it came from; a throw starts the count again', () => {
  const g = zoneGame([144, 529]);
  g.run('tick()'); g.fire(); g.run('tick()');
  for (let i = 0; i < 4; i++) g.lose();
  g.state.legTries = { 144: 1 }; g.lose();   // this run reached the legendary and threw
  for (let i = 0; i < 4; i++) g.lose();
  assert.equal(g.timers.size, 0);
  g.lose(); assert.match(g.frames.at(-1), /连输 5 轮/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 2]); assert.equal(g.adv.zone, null);
  assert.equal(g.run('zoneInfo(144).lost'), true); assert.equal(g.run('queuePlan().pick.id'), 529);
});
test('queue legend zone: never steers a zone you went into, and waits for the week of its own form', () => {
  const g = zoneGame([144]); g.adv.zone = { id: 144, foe: 144, back: 2 };
  g.run('tick()'); assert.match(g.frames.at(-1), /传说区域里不计算/);
  for (let i = 0; i < 6; i++) g.lose();
  assert.equal(g.timers.size, 0); assert.deepEqual(g.calls, []);
  const f = zoneGame([38601], { foe: 386 });
  assert.equal(f.run('queuePlan().pick'), null); assert.equal(f.run('zoneInfo(38601).open'), false);
  f.lz.foe = 38601; f.run('tick()'); f.fire(); assert.deepEqual(f.calls, [['zone', 386]]);
});
test('queue legend zone: deleting its target returns to the original chapter without blacklisting it', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  assert.equal(g.timers.size, 1);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['zone', 144], ['go', 2]]); assert.equal(g.adv.zone, null);
  assert.equal(g.run('zoneInfo(144).lost'), false);
  g.run('enqueue([144]); lastSwitch = 0; tick()'); g.fire();
  assert.deepEqual(g.calls.at(-1), ['zone', 144]);
});
test('queue legend zone: re-adding a deleted target before the callback cancels departure', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  assert.equal(g.timers.size, 1);
  g.run('queue.push({ id: 144, reg: "unova" })'); g.fire();
  assert.deepEqual(g.calls, [['zone', 144]]); assert.equal(g.adv.zone.foe, 144);
  assert.equal(g.run('zoneInfo(144).lost'), false);
  g.run('tick()'); assert.equal(g.timers.size, 0);
});
test('queue legend zone: leaving manually during the deletion delay invalidates the return', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); tick()');
  g.adv.zone = null; g.adv.chapter = 1; g.fire();
  assert.deepEqual(g.calls, [['zone', 144]]); assert.equal(g.adv.chapter, 1);
  assert.equal(g.run('zoneInfo(144).lost'), false);
});
test('queue legend zone: disabling queue automation leaves the zone running even after deletion', () => {
  const g = zoneGame([144]); g.run('tick()'); g.fire();
  g.run('queue = []; saveQueue(); qauto = false; tick()');
  assert.equal(g.timers.size, 0); assert.equal(g.adv.zone.foe, 144);
  assert.deepEqual(g.calls, [['zone', 144]]);
});
test('back to the chapter: the queue keeps no chapter, so a mode picked after it works where the queue left you, in a legend zone too', () => {
  const g = game({ queueMode: true, stored: { 'cc-itemAuto': 'true' } }); g.adv.chapter = 2;
  // A queue and item pair saved before the mode bar loads as the queue alone
  assert.deepEqual(Array.from(g.run('[qauto, itemAuto]')), [true, false]);
  g.run('tick()'); g.fire(); assert.equal(g.calls.at(-1)[0], 'go');
  const away = g.adv.chapter; assert.notEqual(away, 2); assert.equal(g.values.has('cc-landHome'), false);
  g.run('qauto = false; itemAuto = true; tick()');
  assert.doesNotMatch(g.frames.at(-1), /回到原来的/); assert.equal(g.adv.chapter, away);
  const z = zoneGame([144]); z.run('tick()'); z.fire();
  assert.deepEqual(z.calls, [['zone', 144]]);
  z.run('qauto = false; itemAuto = true; tick()');
  assert.equal(z.timers.size, 0); assert.equal(z.adv.zone.foe, 144); assert.deepEqual(z.calls, [['zone', 144]]);
});
test('Pokédex: a historical zone form is spent, but another form and repeatable zones remain huntable', () => {
  const g = zoneGame([386, 144], { foe: 386 });
  g.ns.STORY.REGIONS[0].dex = [1, 99999];
  g.run('NS = { ...NS, POKEDEX: [144, 386, 38601].map(id => ({ id })) }; dexScope = "current"; dexFilter = "missing"');
  g.state.dex[386] = { regs: { unova: true } }; g.state.dex[144] = { regs: { unova: true } };
  assert.equal(g.run('zoneInfo(386).spent'), true); assert.equal(g.run('zoneInfo(386).open'), false);
  assert.equal(g.run('zoneInfo(144).spent'), false); assert.equal(g.run('zoneInfo(144).open'), true);
  assert.equal(g.run('zoneInfo(38601).spent'), false);
  assert.equal(g.run('dexEntries().find(r => r.id === 386).huntable'), false);
  assert.equal(g.run('dexEntries().find(r => r.id === 386).add'), null);
  assert.equal(g.run('dexEntries().find(r => r.id === 144).add'), 144);
  assert.equal(g.run('dexEntries().find(r => r.id === 38601).add'), 38601);
  assert.equal(g.run('queuePlan().pick.id'), 144);
  g.run('queue = []; enqueue(dexEntries().filter(r => r.add != null).map(r => r.add))');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')).map(e => e.id), [144, 38601]);
});

test('Pokédex: legend zones and fixed encounters queue while they wait; other methods name what the game uses', () => {
  const g = zoneGame([], { state: 'locked' });
  g.ns.STORY.REGIONS[0].dex = [1, 999];
  g.ns.Game.DEX = { 104: {}, 138: {}, 144: {}, 172: { baby: true }, 442: {}, 489: {} };
  g.ns.EVOLUTIONS[172] = [{ to: 25 }];
  g.ns.CONFIG.PENSION = { LAYS: { 489: 489, 490: 489 } };
  g.ns.STORY.CHAPTERS[1].steps.push(
    { kind: 'static', name: 'Tower', id: 105, spirit: true, reward: { choices: [104] } },
    { kind: 'static', name: 'Tower', id: 442, night: true, needs: 'soul', needN: 108 },
    { kind: 'trade', name: 'Lab', offers: [['helix-fossil', 138]] });
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }; dexScope = "current"; dexFilter = "missing"');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(dexEntries().map(r => [r.id, r.add, r.zone?.state ?? null, r.spot?.req?.[0]?.item ?? null]))')),
    [[104, null, null, null], [138, null, null, null], [144, 144, 'locked', null], [172, null, null, null], [442, 442, null, 'soul'], [489, null, null, null]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([104, 138, 172, 489].map(id => howOf(id).map(h => h.k)))')), [['gift'], ['fossil'], ['family'], ['lays']]);
});
test('Pokédex: available methods come before later chapters without discarding either source', () => {
  const g = game(); g.adv.unlocked = 1;
  g.ns.CONFIG.CASINOS = [{ name: 'Casino', prizes: [{ id: 333, price: 100 }] }];
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(howOf(333).map(h => [h.k, h.ch ?? null]))')), [['casino', null], ['later', 2]]);
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'gift', name: 'Lab', gift: { choices: [333] } }); g.run('howCache = null');
  assert.equal(g.run('howOf(333).some(h => h.k === "gift" && h.ch === 1 && !h.locked && !h.done)'), true);
  assert.equal(g.run('howOf(333).at(-1).k'), 'later');
  assert.deepEqual(Array.from(g.run('howOf(999)')), []);
});

test('Pokédex: an available 600-coin Porygon prize is not hidden by the chapter 51 gift', () => {
  const g = regionGame([]); g.adv.badges.push('Foudre');
  g.ns.STORY.CHAPTERS[51] = { name: 'Veilstone', steps: [{ kind: 'gift', name: 'House', gift: { key: 'porygon', choices: [137], level: 25 } }] };
  g.ns.CONFIG.CASINOS = [{ name: 'Celadon', city: 'Celadon', regions: ['kanto'], after: 'Foudre', prizes: [{ id: 137, price: 600 }] }];
  assert.deepEqual(Array.from(g.run('howOf(137).map(h => h.k)')), ['casino', 'gift']);
  assert.equal(g.run('howOf(137)[1].ch'), 51); assert.equal(g.run('howOf(137)[1].locked'), true);
  assert.match(g.run('howText(howOf(137))'), /600/);
  assert.match(g.run('howText(howOf(137).filter(h => h.k === "gift"))'), /未|尚|later|reach|unlock/i);
  g.adv.badges = g.adv.badges.filter(b => b !== 'Foudre');
  assert.equal(g.run('howOf(137).find(h => h.k === "casino").locked'), true);
  g.adv.badges.push('Foudre');
  assert.equal(g.run('howOf(137)[0].k'), 'casino'); assert.equal(g.run('howOf(137)[0].locked'), false);
  g.ns.STORY.regionUnlocked = reg => reg !== 'kanto';
  assert.equal(g.run('howOf(137).find(h => h.k === "casino").locked'), true);
});
test('Pokédex: consuming one gift keeps another gift and the casino ahead of the exhausted source', () => {
  const g = game();
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'First House', gift: { key: 'first-porygon', choices: [137] } });
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'gift', name: 'Second House', gift: { key: 'second-porygon', choices: [137] } });
  g.ns.CONFIG.CASINOS = [{ name: 'Casino', prizes: [{ id: 137, price: 600 }] }];
  assert.equal(g.run('howOf(137).length'), 3);
  g.adv.gifts = { 'first-porygon': true }; g.state.dex[137] = { regs: { unova: true } };
  assert.equal(g.run('howOf(137).at(-1).done'), true);
  assert.equal(g.run('howOf(137).at(-1).ch'), 0);
  assert.equal(g.run('howOf(137).slice(0, 2).every(h => !h.done && !h.locked && !h.blocked)'), true);
  assert.equal(g.run('howOf(137).some(h => h.k === "gift" && h.ch === 1 && !h.done)'), true);
  assert.match(g.run('howText(howOf(137).filter(h => h.done))'), /已|领取|claimed|received|spent/i);
  g.adv.gifts['second-porygon'] = true;
  assert.equal(g.run('howOf(137)[0].k'), 'casino');
  assert.equal(g.run('howOf(137).filter(h => h.done).length'), 2);
});
test('Pokédex: all egg, fossil, drop, town trade and daycare alternatives survive the index', () => {
  const g = game();
  for (const ch of [0, 1]) g.ns.STORY.CHAPTERS[ch].steps.push(
    { kind: 'egg', name: 'Nursery', id: [138], once: `egg-${ch}` },
    { kind: 'trade', name: 'Lab', offers: [['helix-fossil', 138]] },
    { kind: 'route', name: 'Egg Route', wild: 0, loot: { 'egg:138': { eggs: 2 } } });
  g.ns.STORY.TOWN_TRADES = { TownA: [[25, 138]], TownB: [[26, 138]] };
  g.ns.CONFIG.PENSION = { LAYS: { 139: 138, 140: 138 } };
  assert.deepEqual(Array.from(g.run('howOf(138).map(h => h.k).sort()')), ['drop', 'drop', 'egg', 'egg', 'fossil', 'fossil', 'lays', 'lays', 'trade', 'trade']);
  g.adv.gifts = { 'egg-0': true };
  assert.equal(g.run('howOf(138).find(h => h.k === "egg" && h.ch === 0).done'), true);
  assert.equal(g.run('howOf(138).find(h => h.k === "egg" && h.ch === 1).done'), false);
});
for (const choices of [[1, 4, 7], [138, 140]]) test(`Pokédex: ${choices.length}-way gifts disclose the one-time choice and mark every alternative spent`, () => {
  const g = game();
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'Choice', gift: { key: 'choice', choices } });
  for (const id of choices) {
    assert.match(g.run(`howText(howOf(${id}))`), /选|choose|choice|one of/i);
    assert.equal(g.run(`howOf(${id})[0].done`), false);
  }
  g.adv.gifts = { choice: choices[0] };
  for (const id of choices) {
    assert.equal(g.run(`howOf(${id})[0].done`), true);
    assert.match(g.run(`howText(howOf(${id}))`), /已|领取|claimed|received|spent/i);
  }
});
test('Pokédex: a spirit task being completed does not consume its separately keyed reward', () => {
  const g = game();
  g.ns.STORY.CHAPTERS[1].steps.push({ kind: 'static', name: 'Tower', id: 105, spirit: true, once: 'tower', reward: { key: 'marowak-child', choices: [104] } });
  g.adv.gifts = { tower: true };
  assert.equal(g.run('howOf(104)[0].done'), false);
  g.adv.gifts['marowak-child'] = true;
  assert.equal(g.run('howOf(104)[0].done'), true);
});
test('Pokédex: starter-dependent gifts keep their branches when the live gift getter changes', () => {
  const g = game(); g.adv.gifts = { 'starter-unova': 495 };
  const gifts = {
    495: { key: 'ogoesse-monkey', choices: [515], level: 10 },
    498: { key: 'ogoesse-monkey', choices: [511], level: 10 },
    501: { key: 'ogoesse-monkey', choices: [513], level: 10 },
  };
  g.ns.STORY.starterOf = (key, choices) => choices.includes(g.adv.gifts[key]) ? g.adv.gifts[key] : null;
  g.ns.STORY.CHAPTERS[0].steps.push({ kind: 'gift', name: 'Starter Lab', gift: { key: 'starter-unova', choices: [495, 498, 501] } });
  g.ns.STORY.CHAPTERS[1].steps.push({
    kind: 'gift', name: 'Dreamyard',
    get gift() { return gifts[g.adv.gifts['starter-unova']] || gifts[501]; },
    byStarter: { starter: 'starter-unova', 495: { gift: gifts[495] }, 498: { gift: gifts[498] } },
  });
  assert.equal(g.run('howOf(515).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(511).find(h => h.k === "gift").blocked'), true);
  assert.match(g.run('howText(howOf(511).filter(h => h.k === "gift"))'), /初始|初选|御三家|starter/i);
  g.adv.gifts['starter-unova'] = 498;
  assert.equal(g.run('howOf(511).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(515).find(h => h.k === "gift").blocked'), true);
  g.adv.gifts['starter-unova'] = 501;
  assert.equal(g.run('howOf(513).some(h => h.k === "gift" && !h.blocked && !h.done)'), true);
  assert.equal(g.run('howOf(515).find(h => h.k === "gift").blocked'), true);
  g.adv.gifts['ogoesse-monkey'] = true;
  for (const id of [511, 513, 515]) assert.equal(g.run(`howOf(${id}).find(h => h.k === "gift").done`), true);
});


test('server tool warning: stops work now and reloads only after the notice grace period, once', () => {
  for (const warn of [g => { g.state.toolWarn = { tool: 'X', banAt: '2030-01-01' }; }, g => { g.document.getElementById = id => (id === 'tool-warn' ? {} : null); }]) {
    const g = game(); g.run('tick()'); assert.equal(g.timers.size, 1);
    const pendingMove = [...g.timers.values()][0].fn;
    warn(g); g.run('tick()');
    assert.ok(g.values.has('seal-pc-off')); assert.deepEqual(g.calls, []);
    assert.equal(g.timers.size, 1);
    const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 120000 && delay <= 300000);
    pendingMove(); g.run('tick(); tick()');
    assert.deepEqual(g.calls, []); assert.equal(g.timers.size, 1); assert.equal(g.run('canAutomate()'), false);
    g.fire(); assert.deepEqual(g.calls, [['reload']]);
    g.run('tick()'); assert.equal(g.timers.size, 0);
  }
});
test('server tool warning: a queued move and background handoff stop before the next polling tick', () => {
  for (const trigger of [g => { g.state.toolWarn = {}; }, g => { g.values.set('seal-pc-off', 'another helper'); }]) {
    const g = game(); g.run('tick()'); trigger(g); g.fire();
    assert.deepEqual(g.calls, []); assert.equal(g.run('off'), true);
    const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 120000 && delay <= 300000);
    g.run('onHide()'); assert.deepEqual(g.adv.loops, [2]);
    g.fire(); assert.deepEqual(g.calls, [['reload']]);
    const hidden = game(); trigger(hidden); hidden.run('onHide()');
    assert.deepEqual(hidden.adv.loops, [2]); assert.equal(hidden.run('off'), true);
  }
});
test('server tool warning: a flag set by Egg Stargazing puts the loops back and reloads', () => {
  const g = game(); g.run('tick(); onHide()'); assert.deepEqual(g.adv.loops, [0]);
  g.values.set('seal-pc-off', '2026-01-01T00:00:00.000Z'); g.run('tick()');
  assert.deepEqual(g.adv.loops, [2]); assert.equal(g.values.has('cc-loopsBackup'), false);
  assert.equal(g.values.get('seal-pc-off'), '2026-01-01T00:00:00.000Z');
  assert.equal(g.calls.some(c => c[0] === 'reload'), false);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['reload']);
});
test('server tool warning: failed persistent storage never starts a reload loop', () => {
  const g = game();
  g.run('localStorage.setItem = () => { throw new Error("quota"); }');
  g.state.toolWarn = {}; g.run('tick()');
  assert.equal(g.run('off'), true); assert.equal(g.values.has('seal-pc-off'), false);
  g.fire(); assert.deepEqual(g.calls, []); assert.equal(g.timers.size, 0);
});
test('server tool warning: failed off-flag storage cannot retain saved automatic modes after the warning expires', () => {
  const g = game({ queueMode: true, stored: { 'cc-auto': 'true', 'cc-itemAuto': 'true', 'cc-stepAuto': 'true', 'cc-roamLock': '641' } });
  g.run('localStorage.setItem = () => { throw new Error("quota"); }');
  g.state.toolWarn = {}; g.run('tick()');
  assert.equal(g.run('autoMode()'), null);
  for (const key of ['cc-auto', 'cc-qauto', 'cc-itemAuto', 'cc-stepAuto', 'cc-roamLock']) assert.equal(g.values.has(key), false);
  const next = game({ stored: { 'cc-auto': 'false', 'cc-qauto': 'false', ...Object.fromEntries(g.values) } });
  next.run('tick()');
  assert.equal(next.run('autoMode()'), null); assert.deepEqual(next.calls, []); assert.equal(next.timers.size, 0);
});
test('server tool warning: missing or unreadable game lock never permits an automatic reload', () => {
  for (const setup of ['NS = null', 'NS = { ...NS, TabLock: null }', 'NS.TabLock.mine = () => { throw new Error("lock"); }']) {
    const g = game(); g.run(setup + '; shutDown()'); g.fire();
    assert.deepEqual(g.calls, []); assert.equal(g.run('off'), true);
  }
});
test('server tool warning: a displaced tab never reloads to take the active game lock', () => {
  const g = game(); g.run('shutDown()');
  g.run('NS = { ...NS, TabLock: { lost: true } }');
  g.fire(); assert.deepEqual(g.calls, []); assert.equal(g.run('off'), true);
});
test('server tool warning: reuses the other helper notice deadline rather than choosing another delay', () => {
  const g = game(), until = Date.now() + 180000;
  let removed = false;
  g.document.getElementById = id => id === 'seal-pc-off-notice' ? { dataset: { until: String(until) }, remove() { removed = true; } } : null;
  g.run('shutDown()');
  const delay = [...g.timers.values()][0].ms;
  assert.ok(delay > 175000 && delay <= 180000); assert.equal(removed, false);
  g.fire(); assert.equal(removed, true); assert.deepEqual(g.calls, [['reload']]);
});

function previewGame() {
  const g = game();
  Object.assign(g.ns.Game, { fixedRoll: () => .4, capFor: () => 0, isLegend: () => false, DEX: {}, PREVO: {} });
  Object.assign(g.ns.CONFIG, { STAGE_ODDS: [70, 25, 5], MAX_LEVEL: 100, CONDITIONAL_WILD: { RULES: [] } });
  Object.assign(g.ns.STORY, { regionOf: () => ({ key: 'unova', dex: [1, 649] }), firstChapterOf: () => 0, RARE_WILD: {} });
  Object.assign(g.ns.DAYTIME, { indoorNode: () => false });
  Object.assign(g.ns.WEATHER, { encounterMult: () => 1 });
  g.ns.Adventure.habitatKey = n => n.habitat;
  g.adv.nodes = [{ type: 'wild', species: [1], lv: [20, 20] }];
  return g;
}
// What the next numbered wild battle on node i draws, through the numbering steering uses
const drawAt = (g, i = 0) => g.run(`previewWild(ADV().nodes[${i}], ADV().chapter, numberedAhead().find((x) => x.i === ${i}).n)`);
test('preview: original encounter order and per-entry levels determine the expected species', () => {
  const g = previewGame();
  g.adv.nodes[0].pool = [{ id: 20, w: 1, min: 5, max: 5 }, { id: 1, w: 3, min: 8, max: 8 }];
  g.ns.Game.fixedRoll = () => .1;
  const r = drawAt(g);
  assert.equal(r.entries[0].id, 20); assert.equal(r.level, 5); assert.equal(r.kind, 'guess');
});
test('preview: habitat display sorting is reversed before the deterministic draw', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 9 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 9, min: 8, max: 8, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.fixedRoll = () => .05;
  const r = drawAt(g); assert.equal(r.entries[0].id, 1); assert.equal(r.level, 5);
});
test('preview: evolution stays probabilistic, weighted by active buffs', () => {
  const g = previewGame(); g.ns.EVOLUTIONS[1] = [{ to: 2, level: 16 }];
  g.ns.Game.tierOf = id => ({ key: id === 2 ? 'rare' : 'normal' });
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 2 }; g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  const r = drawAt(g);
  assert.deepEqual(Array.from(r.entries, e => e.id), [1, 2]);
  assert.ok(Math.abs(r.entries[0].p - 70 / 120) < 1e-12);
  assert.ok(Math.abs(r.entries[1].p - 50 / 120) < 1e-12);
});
test('preview: a habitat draw applies an active berry exactly once', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 1 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 1, min: 5, max: 5, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.tierOf = id => ({ key: id === 20 ? 'rare' : 'normal' });
  g.state.dex[1] = { regs: { unova: true } }; g.state.dex[20] = { regs: { unova: true } };
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 3 }; g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  // Weights 1 and 3 of 4: a roll of .2 stays on 1 (a double boost would reach 20), .3 reaches 20 (no boost would stay on 1)
  g.ns.Game.fixedRoll = () => .2; assert.equal(drawAt(g).entries[0].id, 1);
  g.ns.Game.fixedRoll = () => .3; assert.equal(drawAt(g).entries[0].id, 20);
  delete g.state.buffs.rare; assert.equal(drawAt(g).entries[0].id, 1);
});
test('preview: a berry eaten for a battle weighs its draw as one working then; one working now stops counting once it runs out before the battle at the recent pace', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 1 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 1, min: 5, max: 5, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.tierOf = id => ({ key: id === 20 ? 'rare' : 'normal' });
  g.state.dex[1] = { regs: { unova: true } }; g.state.dex[20] = { regs: { unova: true } };
  g.ns.CONFIG.BUFF_BERRIES.razz = { family: 'rare', mult: 3 };
  g.ns.Game.fixedRoll = () => .3;   // 1 with no berry, 20 under it
  g.state.wildN = 50;
  const draw = (k, draws = []) => g.run(`previewWild(ADV().nodes[0], ADV().chapter, ${50 + k}, drawBoosts(${50 + k}, "unova", ${JSON.stringify(draws)})).entries[0].id`);
  assert.equal(draw(0), 1); assert.equal(draw(0, ['razz']), 20);
  // Ten minutes left: before the pace is known it counts; at 10 battles an hour it covers the next battle (6 minutes
  // away), not the one after (12)
  g.state.buffs.rare = { key: 'razz', until: Date.now() + 600000 };
  assert.equal(draw(2), 20);
  g.run('paceLog.splice(0, paceLog.length, { t: Date.now() - 3600e3, n: 40 }, { t: Date.now(), n: 50 })');
  assert.equal(draw(1), 20); assert.equal(draw(2), 1);
  assert.equal(draw(2, ['razz']), 20);
  // One eaten on the side a link leaves from does nothing in the region it opened
  delete g.state.buffs.rare; g.ns.Game.homeKey = (reg) => reg; g.state.link = { to: 'unova', side: 'from' };
  assert.equal(draw(0, ['razz']), 1);
});

// Encounter shares under the berries the game has active. Species 1 and 3 are ordinary, 2 is rare; the fixture zonePool
// gives every species of a node the same 10 share, which is what the game reports with no berry active.
function buffGame() {
  const g = previewGame();
  let now = Date.now();
  g.ns.Game.now = g.ns.Game.time = () => now;
  g.ns.Game.tierOf = id => ({ key: id === 2 || id === 529 ? 'rare' : 'normal' });
  Object.assign(g.ns.CONFIG.BUFF_BERRIES, { razz: { family: 'rare', mult: 3 }, nanab: { family: 'dex', mult: 2 } });
  g.adv.nodes = [{ type: 'wild', name: 'Grass', species: [1, 2], lv: [20, 20] }];
  for (const id of [1, 2, 3]) g.state.dex[id] = { regs: { unova: true } };
  const eat = (family, key, ms = 600000, side) => { g.state.buffs[family] = { key, until: now + ms, ...(side ? { side } : {}) }; };
  const shares = (ch = 0, node = 'ADV().nodes[0]') => Object.fromEntries(Array.from(g.run(`encounterPool(${node}, ${ch})`), e => [e.id, e.pct]));
  return { ...g, eat, shares, at: t => { now = t; }, now: () => now };
}
const near = (actual, expected) => {
  for (const [id, p] of Object.entries(expected)) assert.ok(Math.abs(actual[id] - p) < 1e-9, `${id}: ${actual[id]} != ${p}`);
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
};
test('buffs: an active rare berry reweights the encounter shares until it runs out, without touching the save', () => {
  const g = buffGame(), same = 'JSON.stringify(encounterPool(ADV().nodes[0], 0)) === JSON.stringify(NS.Adventure.zonePool(ADV().nodes[0], 0, true, null, true, true))';
  near(g.shares(), { 1: 10, 2: 10 }); assert.equal(g.run(same), true);
  g.eat('rare', 'razz');
  const before = JSON.stringify(g.state);
  near(g.shares(), { 1: 5, 2: 15 }); assert.equal(JSON.stringify(g.state), before);
  // Entries that are off now keep the game's own conditions
  const base = g.ns.Adventure.zonePool;
  g.ns.Adventure.zonePool = (...args) => [...base(...args), { id: 7, on: false, pct: 0, when: ['rain'] }];
  const off = g.run('encounterPool(ADV().nodes[0], 0).find(e => e.id === 7)');
  assert.equal(off.on, false); assert.deepEqual(Array.from(off.when), ['rain']);
  near(g.shares(), { 1: 5, 2: 15, 7: 0 });
  g.ns.Adventure.zonePool = base;
  g.at(g.now() + 599999); near(g.shares(), { 1: 5, 2: 15 });
  g.at(g.now() + 2); near(g.shares(), { 1: 10, 2: 10 }); assert.equal(g.run(same), true);
  // A buff naming no known berry does nothing
  g.state.buffs.rare = { key: 'mystery', until: g.now() + 600000 }; near(g.shares(), { 1: 10, 2: 10 });
});
test('buffs: rare and Pokédex berries stack, and the shares are renormalized rather than multiplied', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 2, 3];
  delete g.state.dex[2]; delete g.state.dex[3];
  g.eat('rare', 'razz'); g.eat('dex', 'nanab');
  // Weights 1, 3 × 2 and 2 of 9, over the same total share of 30
  near(g.shares(), { 1: 30 / 9, 2: 20, 3: 60 / 9 });
  // A registration elsewhere does not count; one in the destination's home Pokédex does
  g.state.dex[3] = { regs: { kanto: true } }; near(g.shares(), { 1: 30 / 9, 2: 20, 3: 60 / 9 });
  g.ns.Game.homeKey = reg => reg === 'unova' ? 'home' : reg;
  g.state.dex[1] = { regs: { home: true } }; g.state.dex[3] = { regs: { home: true } };
  near(g.shares(), { 1: 30 / 8, 2: 22.5, 3: 30 / 8 });
  g.state.buffs = {}; near(g.shares(), { 1: 10, 2: 10, 3: 10 });
});
test('buffs: shares are those of the destination region, its split side and its own registrations', () => {
  const g = buffGame(); g.adv.nodes[0].species = [1, 3];
  g.ns.STORY.regionOf = ch => ({ key: ch === 2 ? 'johto' : 'unova', dex: [1, 649] });
  delete g.state.dex[3]; g.state.dex[1] = { regs: { unova: true, johto: true } };
  g.eat('dex', 'nanab');
  near(g.shares(0), { 1: 20 / 3, 3: 40 / 3 });
  g.state.dex[3] = { regs: { unova: true } };
  near(g.shares(0), { 1: 10, 3: 10 });
  near(g.shares(2), { 1: 20 / 3, 3: 40 / 3 });
  // A berry eaten on the side the link leaves from does not follow you into the linked region
  g.state.dex[3] = { regs: {} }; g.eat('dex', 'nanab', 600000, 'from'); g.state.link = { to: 'johto', side: 'from' };
  near(g.shares(0), { 1: 20 / 3, 3: 40 / 3 });
  near(g.shares(2), { 1: 10, 3: 10 });
});
test('buffs: source rates follow a berry within the same minute; phenomena and fixed encounters keep their own odds', () => {
  const g = buffGame();
  g.ns.STORY.CHAPTERS[0].steps = [{ kind: 'route', name: 'Grass', wild: 2, species: [1, 2] }, { kind: 'static', name: 'Gate', id: 143 }];
  const exp = (id, ch = 0) => g.run(`spotIndex("unova").get(${id}).find(s => s.ch === ${ch}).exp`);
  const all = () => [exp(1), exp(2), exp(143), exp(529, 1)].map(v => Math.round(v * 1e9) / 1e9);
  const [, , fixed, phenom] = all();
  assert.deepEqual(all().slice(0, 2), [20, 20]);
  g.eat('rare', 'razz');
  assert.deepEqual(all(), [10, 30, fixed, phenom]);
  g.eat('dex', 'nanab'); assert.deepEqual(all(), [10, 30, fixed, phenom]);   // 143 and 529 are unregistered
  g.at(g.now() + 600001); assert.deepEqual(all(), [20, 20, fixed, phenom]);
  // Registering a species changes its Pokédex berry share at once
  delete g.state.dex[2]; g.eat('dex', 'nanab');
  assert.ok(Math.abs(exp(1) - 40 / 3) < 1e-9 && Math.abs(exp(2) - 80 / 3) < 1e-9);
  g.catchMon(2, 'unova'); assert.deepEqual(all(), [20, 20, fixed, phenom]);
  assert.deepEqual(g.calls, []);
});
test('preview: an ongoing battle, a free roamer and static nodes take no wild number', () => {
  const g = previewGame(), numbers = []; g.state.wildN = 9;
  const wild = { type: 'wild', species: [1], lv: [20, 20] };
  g.adv.nodes = [wild, { ...wild, roamer: 641 }, { type: 'static', id: 25, level: 5 }, { ...wild }];
  g.adv.battle = { kind: 'wild', wk: 8, enemies: [{ id: 20, level: 18 }] };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  const before = JSON.stringify(g.state);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(numberedAhead())')), [{ i: 3, n: 9 }]);
  assert.equal(drawAt(g, 3).entries[0].id, 1);
  assert.deepEqual(numbers, [9, 9]); assert.equal(JSON.stringify(g.state), before); assert.deepEqual(g.calls, []);
});
test('preview: missing wild counter is derived without initializing the game save', () => {
  const g = previewGame(), numbers = []; g.state.stats = { battles: 17 };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  drawAt(g); assert.deepEqual(numbers, [17, 17]); assert.equal('wildN' in g.state, false);
});
test('preview: phenomenon draw accounts for the initial level roll and local branch', () => {
  const g = previewGame(); g.adv.nodes[0].phenom = 'dust';
  const slots = [];
  g.ns.Game.fixedRoll = (key, n, slot) => { slots.push(slot); return slot === 2 ? .2 : .4; };
  assert.equal(drawAt(g).entries[0].id, 1);
  assert.deepEqual(slots, [0, 1, 2, 3, 4]);
  g.ns.Game.fixedRoll = (key, n, slot) => slot === 2 ? .01 : .4;
  assert.equal(drawAt(g).entries[0].id, 529);
});
test('preview: environmental changes recompute predictions and leave automation targets untouched', () => {
  const g = previewGame(); g.adv.nodes[0] = { type: 'wild', special: true, pool: [
    { id: 1, w: 1, min: 5, max: 5, when: ['sun'] }, { id: 20, w: 1, min: 5, max: 5, when: ['rain'] },
  ] };
  assert.equal(drawAt(g).entries[0].id, 1);
  g.ns.WEATHER.current = () => 'rain'; assert.equal(drawAt(g).entries[0].id, 20);
  assert.deepEqual(Array.from(g.run('picks')), [529]);
});
test('preview: a draw that cannot be made gives steering no chance on that node instead of a guess', () => {
  const g = previewGame(); g.ns.Game.fixedRoll = () => { throw new Error('unavailable'); };
  const r = g.run('landOdds(ADV().nodes[0], ADV().chapter, 9)');
  assert.equal(r.p, 0); assert.deepEqual(Array.from(r.entries), []); assert.deepEqual(Array.from(r.hits), []);
});

// Wild shinies. Battle numbers run from 100; fixedRoll('wild', n) is under the rate only for the numbers in `shiny`.
// This run (chapter 0) holds two wild nodes of species 1; chapter 2's daytime route gives 333, two wild Pokémon a run.
// A draw is the node's first species, so where a number lands decides what it meets.
function shinyGame({ wildN = 100, shiny = [101], stored = {} } = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-shinyAuto': 'true', 'cc-shinyPicks': '[333]', ...stored } });
  const set = new Set(shiny), rolls = { wild: [], catch: [0.1, 0.1, 0.1, 0.1] };
  g.state.wildN = wildN; g.state.trainer = { since: 1, id: 7 };
  Object.assign(g.ns.CONFIG, { SHINY_RATE: 0.01, CAPTURE_MAX: 0.6, CAPTURE_BONUS: 0.6, LEGENDARY_CAPTURE_RATE: 3 });
  Object.assign(g.ns.Game, {
    shinyRate: () => 0.01, capFor: () => 0, isLegend: () => false, PREVO: {},
    DEX: { 1: { captureRate: 255, types: ['grass'] }, 333: { captureRate: 45, types: ['normal'] } },
    fixedRoll: (key, n, slot) => key === 'wild' ? (rolls.wild.push(n), set.has(n) ? 0.001 : 0.9) : key === 'wildcatch' ? rolls.catch[slot] : 0.4,
  });
  g.adv.nodes = [1, 1].map(id => ({ type: 'wild', name: 'Cave', bg: 'cave', species: [id] }));
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: [{ id: node.species?.[0] ?? 1, p: 1 }] })');
  return { ...g, set, rolls };
}
test('shiny: a scan holds until the save passes the shiny it found, and starts over for another trainer', () => {
  const g = shinyGame({ shiny: [105, 130] }), next = () => g.run('nextShiny(wildNext(), shinyRate("unova"))');
  assert.equal(next(), 105); assert.deepEqual(g.rolls.wild, [100, 101, 102, 103, 104, 105]);
  g.state.wildN = 104; assert.equal(next(), 105); assert.equal(g.rolls.wild.length, 6);
  g.state.wildN = 106; assert.equal(next(), 130); assert.equal(g.rolls.wild.length, 6 + 25);
  g.state.trainer = { since: 1, id: 8 }; assert.equal(next(), 130); assert.equal(g.rolls.wild.length, 6 + 25 + 25);
});
test('shiny: the active shiny berry decides the next number, and a wild battle on now hands its number back', () => {
  const g = shinyGame({ shiny: [] });
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 103: 0.015, 110: 0.005, 120: 0.03 })[n] ?? 0.9 : 0.4);
  g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  let f = g.run('shinyForecast()');
  assert.deepEqual([f.now, f.active], [110, null]);
  // 103 is shiny only under the berry's doubled rate, 120 under neither; the list holds both kinds either way
  assert.deepEqual(Array.from(f.ahead, (h) => [h.n, h.plain]), [[103, false], [110, true]]);
  g.state.buffs.shiny = { key: 'starf', until: Date.now() + 600000 };
  f = g.run('shinyForecast()');
  assert.deepEqual([f.now, f.active], [103, 'starf']);
  assert.deepEqual(Array.from(f.ahead, (h) => [h.n, h.plain]), [[103, false], [110, true]]);
  g.adv.battle = { kind: 'wild', wk: 99, enemies: [{ id: 1, level: 5 }] };
  assert.equal(g.run('wildAfterMove()'), 99);
  g.state.wildN = 101; assert.equal(g.run('wildAfterMove()'), 101);
});
// 103 is shiny only under the shiny berry's doubled rate, 110 at the base rate. The berry switch clicks the berry's cell in
// the game's Consumables box; here a click either eats (the game sets the buff) or is not taken.
function berryGame({ wildN, eats, stored = {} }) {
  const g = shinyGame({ wildN, shiny: [], stored: { 'cc-shinyAuto': 'false', 'cc-berryAuto': 'true', ...stored } });
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 103: 0.015, 110: 0.005 })[n] ?? 0.9 : 0.4);
  g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  const clicks = [];
  let have = 2;
  g.ns.Game.itemCount = (key) => (key === 'starf' ? have : 0);
  g.document.querySelector = (sel) => (sel !== '#bag-panel .bag-cell[data-k="starf"]' ? null : { click: () => {
    clicks.push(g.state.wildN);
    if (eats) { have--; g.state.buffs.shiny = { key: 'starf', until: Date.now() + 3600e3 }; }
  } });
  const berry = () => { g.run('tick()'); return JSON.parse(g.run('JSON.stringify(berryState)')); };
  const pace = (n) => g.run(`paceLog.splice(0, paceLog.length, { t: Date.now() - 3600e3, n: ${n - 10} }, { t: Date.now(), n: ${n} })`);
  return { ...g, clicks, berry, pace, setHave: (n) => { have = n; } };
}
test('shiny berry: with no pace yet, eats within 5 battles of the battle only the berry makes shiny, then holds while it lasts', () => {
  const g = berryGame({ wildN: 90, eats: true });
  assert.deepEqual(g.berry(), { k: 'at', n: 98 });
  assert.equal(g.timers.size, 0);
  g.state.wildN = 98;
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  g.fire();
  assert.deepEqual(g.clicks, [98]);
  assert.deepEqual(g.berry(), { k: 'lasts', n: 103 });
  assert.equal(g.timers.size, 0);
  // Without a berry left nothing is clicked
  delete g.state.buffs.shiny; g.setHave(0);
  assert.deepEqual(g.berry(), { k: 'none', n: 103 });
  assert.equal(g.timers.size, 0);
});
test('shiny berry: at the recent pace, eats 5 minutes and at least 3 battles ahead, tops up a berry that runs out first, drops a click no longer due, stops after two clicks not taken', () => {
  const g = berryGame({ wildN: 90, eats: false });
  // 120 battles an hour: 5 minutes are 10 battles
  g.run('paceLog.splice(0, paceLog.length, { t: Date.now() - 600e3, n: 70 }, { t: Date.now(), n: 90 })');
  assert.deepEqual(g.berry(), { k: 'at', n: 93 });
  // 10 battles an hour: 5 minutes are under one battle, so it eats 3 battles ahead
  g.pace(90);
  assert.deepEqual(g.berry(), { k: 'at', n: 100 });
  g.state.wildN = 100; g.pace(100);
  // The active berry ends in 10 minutes, before battle 103 comes 18 minutes from now
  g.state.buffs.shiny = { key: 'starf', until: Date.now() + 10 * 60000 };
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  g.state.buffs.shiny.until = Date.now() + 20 * 60000;
  assert.deepEqual(g.berry(), { k: 'lasts', n: 103 });
  g.fire();
  assert.deepEqual(g.clicks, []);
  delete g.state.buffs.shiny;
  g.berry(); g.fire(); g.berry(); g.fire();
  assert.deepEqual(g.clicks, [100, 100]);
  assert.deepEqual(g.berry(), { k: 'failed', n: 103 });
  assert.equal(g.timers.size, 0);
});
test('shiny berry: with berries in the bag and the switch off, a pick for a battle only the berry makes shiny has steering plan for it and eat one in time', () => {
  const g = berryGame({ wildN: 98, eats: true, stored: { 'cc-shinyAuto': 'true', 'cc-berryAuto': 'false', 'cc-shinyPicks': '[]' } });
  assert.equal(g.berry(), null);
  assert.equal(g.run('landNext().n'), 110);
  g.run('chooseShiny(1, 103)');
  const next = g.run('landNext()');
  assert.deepEqual([next.n, next.mult, next.berry], [103, 2, 'starf']);
  assert.deepEqual(g.berry(), { k: 'soon', n: 103 });
  // Steering's move for 103 is due in the same tick; both run
  for (let i = 0; i < 4 && g.timers.size; i++) g.fire();
  assert.deepEqual(g.clicks, [98]);
  // With steering off the pick steers nothing, so no berry is eaten for it
  const off = berryGame({ wildN: 98, eats: true, stored: { 'cc-berryAuto': 'false', 'cc-shinyPicks': '[]' } });
  off.run('chooseShiny(1, 103)');
  assert.equal(off.berry(), null);
  assert.equal(off.run('landNext().n'), 110);
});
// Kanto holds chapter 2 and its Pokédex is complete, which doubles its rate: 101 is shiny only there, 130 anywhere
function completeGame(picks, stored = {}) {
  const g = shinyGame({ shiny: [], stored: { 'cc-shinyPicks': JSON.stringify(picks), ...stored } });
  Object.assign(g.ns.STORY, { REGIONS: [{ key: 'unova' }, { key: 'kanto' }], regionOf: (ch) => ({ key: ch === 2 ? 'kanto' : 'unova' }), regionUnlocked: () => true });
  Object.assign(g.ns.Game, {
    shinyRate: (reg) => (reg === 'kanto' ? 0.02 : 0.01),
    fixedRoll: (key, n) => (key === 'wild' ? ({ 101: 0.015, 130: 0.001 })[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4),
  });
  return g;
}
test('shiny: a battle shiny only in a region whose Pokédex is complete is listed with that region, steered there, and never held on a run elsewhere', () => {
  const g = completeGame([333]), f = g.run('shinyForecast()');
  assert.equal(f.now, 130);
  assert.deepEqual(Array.from(f.away, (h) => [h.n, Array.from(h.away)]), [[101, ['kanto']]]);
  assert.equal(g.run('landNext().n'), 101);
  g.run('tick()'); g.fire();
  assert.deepEqual(g.calls, [['go', 2]]);
  // Only Unova gives species 1: this run meets 101, which is not shiny there, so steering holds nothing and moves nowhere
  const u = completeGame([1]);
  assert.equal(u.run('numberedAhead(ADV()).some((x) => x.n === 101)'), true);
  u.run('tick()');
  assert.equal(u.timers.size, 0);
  assert.deepEqual(u.calls, []);
  assert.equal(u.run('landPlan().stay'), null);
  const s = u.run('shinyStep()');
  assert.deepEqual([s.i, s.n, Array.from(s.away)], [-1, 101, ['kanto']]);
});
test('shiny list: reaches the same battle in every opened region, so moving where a complete Pokédex doubles the rate keeps the later shinies listed', () => {
  // Unova at 0.01 is shiny at 110, 120 and 140; Kanto, its Pokédex complete, at 0.02 at 105, 115, 125 and 135 as well
  const g = completeGame([333]);
  const roll = { 105: 0.015, 110: 0.005, 115: 0.015, 120: 0.005, 125: 0.015, 135: 0.015, 140: 0.005 };
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? roll[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4);
  const listed = () => Array.from(g.run('shinyList(shinyForecast())'), (h) => [h.n, h.away ? Array.from(h.away) : []]);
  // In Unova those only Kanto gives are marked as Kanto's
  assert.deepEqual(listed(), [[105, ['kanto']], [110, []], [115, ['kanto']], [120, []], [125, ['kanto']], [135, ['kanto']], [140, []]]);
  // In Kanto every one is shiny here, and the list runs as far
  g.adv.chapter = 2;
  assert.deepEqual(listed(), [[105, []], [110, []], [115, []], [120, []], [125, []], [135, []], [140, []]]);
});
test('shiny: a battle only the shiny berry makes shiny in a region whose Pokédex is complete is listed with that region, and steering alone goes there and eats one for it', () => {
  // With a berry doubling the rate, 115 (rolling 0.03) is shiny in Kanto (0.04) and not in Unova (0.02)
  const berried = (stored) => {
    const g = completeGame([333], { 'cc-berryAuto': 'true', ...stored }), roll = g.ns.Game.fixedRoll;
    g.state.wildN = 105;
    g.ns.Game.fixedRoll = (key, n) => (key === 'wild' && n === 115 ? 0.03 : roll(key, n));
    g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
    g.ns.Game.itemCount = (key) => (key === 'starf' ? 2 : 0);
    return g;
  };
  const g = berried({});
  assert.deepEqual(Array.from(g.run('shinyForecast()').away, (h) => [h.n, h.plain, Array.from(h.away)]), [[115, false, ['kanto']]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(landNext())')), { n: 115, mult: 2, berry: 'starf' });
  assert.equal(g.run('berryDue().n'), 115);
  // Steering off, nothing takes you to Kanto: no berry for it, and the next shiny is the plain one
  const off = berried({ 'cc-shinyAuto': 'false' });
  assert.equal(off.run('berryDue()'), null);
  assert.equal(off.run('landNext().n'), 130);
});
test("shiny: battles shiny only in another region are marked over the whole list, not only up to the third shiny at that region's rate", () => {
  // 101 to 104 are shiny only in Kanto (0.015 under its doubled 0.02); the list runs to 130, the next shiny here
  const g = completeGame([333]);
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? ({ 101: 0.015, 102: 0.015, 103: 0.015, 104: 0.015, 130: 0.001 })[n] ?? 0.9 : key === 'wildcatch' ? 0.1 : 0.4);
  assert.deepEqual(Array.from(g.run('shinyForecast()').away, (h) => h.n), [101, 102, 103, 104]);
});
test('shiny list: runs to the third shiny at the base rate, carries on as the save moves, starts over on a handback', () => {
  const g = shinyGame({ shiny: [] }), rolls = [];
  const plan = { 102: 0.005, 104: 0.015, 107: 0.005, 109: 0.005, 111: 0.015, 115: 0.005 };
  g.ns.Game.fixedRoll = (key, n) => (key === 'wild' ? (rolls.push(n), plan[n] ?? 0.9) : 0.4);
  const ahead = () => Array.from(g.run('shinyAhead(wildNext(), 0.01, 0.02)'), (h) => (h.plain ? h.n : -h.n));
  assert.deepEqual(ahead(), [102, -104, 107, 109]);
  assert.equal(rolls.length, 10);   // 100 to 109
  g.state.wildN = 105;
  assert.deepEqual(ahead(), [107, 109, -111, 115]);
  assert.equal(rolls.length, 16);   // only 110 to 115 are new
  g.state.wildN = 104;
  assert.deepEqual(ahead(), [-104, 107, 109, -111, 115]);
  assert.equal(rolls.length, 28);   // 104 to 115 again
});
test('shiny recommendations: the guide order, the wild form whose one ball lands most often, the lower on a tie, none whose shiny is held', () => {
  const g = shinyGame();
  Object.assign(g.ns.Game.PREVO, { 289: { from: 288, level: 36 }, 288: { from: 287, level: 18 }, 445: { from: 444, level: 48 }, 444: { from: 443, level: 24 } });
  Object.assign(g.ns.Game.DEX, { 287: { captureRate: 255 }, 288: { captureRate: 120 }, 443: { captureRate: 45 }, 444: { captureRate: 45 }, 589: { captureRate: 75 }, 609: { captureRate: 45 }, 530: { captureRate: 60 }, 235: { captureRate: 45 } });
  g.ns.STORY.CHAPTERS[2].league = true;
  g.run(`spotIndex = () => new Map([[287, [{ ch: 1 }]], [288, [{ ch: 0 }]], [443, [{ ch: 0 }]], [444, [{ ch: 1 }]],
    [589, [{ ch: 0, st: {} }]], [609, [{ ch: 1, ph: 'dust' }]], [530, [{ ch: 2 }]], [235, [{ ch: 0 }]]])`);
  const recs = g.run('shinyRecs()');
  assert.deepEqual(Array.from(recs, (r) => [r.rank, r.target, r.id, r.score, +r.p.toFixed(4)]), [[2, 289, 287, 98, 0.6], [7, 445, 443, 69, 0.1059]]);
  assert.deepEqual(Array.from(recs[0].steps, (s) => s.level), [18, 36]);
  // 589 only as a fixed encounter, 609 only from a phenomenon and 530 only in a league chapter are left out, and 235
  // on a route all the same: the guide ranks it past its first 100
  // A shiny held now, of the species or of a lower form that evolves into it, drops the species at once, while the
  // route list is still cached; one no longer held (lost) does not
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 289 ? 'caught' : 'seen');
  assert.deepEqual(Array.from(g.run('shinyRecs()'), (r) => r.target), [445]);
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 444 ? 'caught' : shiny && id === 288 ? 'lost' : 'seen');
  assert.deepEqual(Array.from(g.run('shinyRecs()'), (r) => r.target), [289]);
});
test('shiny targets: a species stands for its best wild form; a stored target no route gives moves to it', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[289, 288, 445]' } });
  Object.assign(g.ns.Game.PREVO, { 289: { from: 288, level: 36 }, 288: { from: 287, level: 18 } });
  Object.assign(g.ns.Game.DEX, { 287: { captureRate: 255 }, 288: { captureRate: 120 } });
  g.run('spotIndex = () => new Map([[287, [{ ch: 1 }]], [288, [{ ch: 0 }]]])');
  // What the search adds: the form whose one ball lands most often, the species itself when no route gives any
  assert.deepEqual([289, 288, 287, 445].map((id) => g.run(`shinyFormId(${id})`)), [287, 287, 287, 445]);
  // 289 moves to 287; 288, which a route gives, and 445, with no route form, stay
  g.run('normShinyPicks()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyPicks')), [288, 445, 287]);
  // On a tie the lower form, which a wild line shows far more often (70:25:5): Deino for Hydreigon, all three on routes
  Object.assign(g.ns.Game.PREVO, { 635: { from: 634, level: 64 }, 634: { from: 633, level: 50 } });
  Object.assign(g.ns.Game.DEX, { 633: { captureRate: 45 }, 634: { captureRate: 45 }, 635: { captureRate: 45 } });
  g.run(`routeWildCache = { key: '', ids: new Set() }; spotIndex = () => new Map([[633, [{ ch: 1 }]], [634, [{ ch: 1 }]], [635, [{ ch: 1 }]]])`);
  assert.equal(g.run('shinyFormId(635)'), 633);
});
test('shiny landing goal: earlier targets first while the tries left still land them more likely than not', () => {
  const g = shinyGame();
  const o = (...hits) => ({ hits: hits.map(([id, p, ok = true]) => ({ id, p, ok })) });
  const goal = (opts, picks, left) => Array.from(g.run(`landGoal(${JSON.stringify(opts)}, new Set(${JSON.stringify(picks)}), ${left})`));
  // The first target goes first wherever a place gives it at a fair chance, even with a later one likelier elsewhere
  assert.deepEqual(goal([o([588, 0.263]), o([607, 0.737])], [588, 607], 10), [588]);
  // A target this battle gives nowhere, or only where its ball fails, hands over to the next
  assert.deepEqual(goal([o([607, 0.737])], [588, 607], 10), [588, 607]);
  assert.deepEqual(goal([o([588, 0.737, false]), o([607, 0.737])], [588, 607], 10), [588, 607]);
  // A long shot keeps first place only while the tries left make it likely: 10% a try is 65% over ten, 47% over six
  assert.deepEqual(goal([o([588, 0.1]), o([607, 0.737])], [588, 607], 10), [588]);
  assert.deepEqual(goal([o([588, 0.1]), o([607, 0.737])], [588, 607], 6), [588, 607]);
  // A third target waits while the first two are in reach
  assert.deepEqual(goal([o([607, 0.737]), o([43, 1])], [588, 607, 43], 10), [588, 607]);
});
test('shiny landing: moves where a fresh run puts the shiny on a target, after a bounded wait', () => {
  const g = shinyGame();
  g.run('tick()');
  assert.equal(g.timers.size, 1); assert.match(g.frames.at(-1), /重开到/);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]); assert.equal(g.run('landRun.moves'), 1);
});
test('shiny landing: holds a run that already puts the shiny on a target; the chapter replay waits until it passes', () => {
  const g = shinyGame({ stored: { 'cc-auto': 'true' } });
  g.adv.nodes[1].species = [333];
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：333/);
  g.state.wildN = 102; g.adv.node = 2; g.run('tick()');
  assert.equal(g.timers.size, 1); g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('shiny landing: a shiny met on another species is met again where a fresh run gives a target; a target is left to the game', () => {
  const g = shinyGame({ wildN: 101, shiny: [100] });
  g.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 1, level: 5, shiny: true }] };
  g.run('tick()'); assert.match(g.frames.at(-1), /这只异色是1，不是目标/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  const h = shinyGame({ wildN: 101, shiny: [100] });
  h.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 333, level: 5, shiny: true }] };
  h.run('tick()'); assert.equal(h.timers.size, 0); assert.match(h.frames.at(-1), /异色333出现了/);
});
test('shiny landing: a move is dropped when its shiny passes, the targets go or the destination stops giving one', () => {
  for (const change of [
    g => { g.state.wildN = 102; },
    g => { g.run('shinyPicks.clear()'); },
    g => { g.phase('night'); },
  ]) {
    const g = shinyGame(); g.run('tick()'); change(g); g.fire(); assert.deepEqual(g.calls, []);
  }
});
test("shiny landing: the battle's own shake rolls decide the one ball, so a target it misses is never steered to", () => {
  const g = shinyGame();
  g.rolls.catch = [0.2, 0.9, 0.3, 0.1];
  assert.ok(Math.abs(g.run('catchNeed(101)') - 0.9 ** 4) < 1e-12);
  g.ns.Game.DEX[333].captureRate = 255;
  assert.equal(g.run('catchChance(333, 1)'), 0.6); assert.ok(Math.abs(g.run('catchChance(333, 1.5)') - 0.9) < 1e-12);
  g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
  const o = g.run('landOdds({ type: "wild", species: [333] }, 2, 101)');
  assert.deepEqual([o.p, o.hits[0].ok, o.hits[0].berry], [0, false, 'golden-razz']);
  assert.equal(g.run('landOdds({ type: "wild", species: [333], veil: ["normal"] }, 2, 101).hits.length'), 0);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /出不了抓得到的目标/);
  g.state.buffs.capture = { key: 'golden-razz', until: Date.now() + 600000 };
  g.run('tick()'); assert.equal(g.timers.size, 1);
});
test('shiny landing: a shiny too far ahead is only named, capture off holds back, ten misses give a number up', () => {
  const far = shinyGame({ shiny: [141] }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /第 141 场是异色，还要 41 场/);
  const off = shinyGame(); off.adv.capture.on = false; off.run('tick()');
  assert.equal(off.timers.size, 0); assert.match(off.frames.at(-1), /自动捕捉没开/);
  const g = shinyGame();
  for (let i = 0; i < 10; i++) { g.run('tick()'); g.fire(); }
  assert.deepEqual(g.calls.slice(0, 2), [['go', 2], ['restart', 2]]); assert.equal(g.calls.length, 10);
  // Given up, steering lets go: back to the chapter it left, where it names the miss
  g.run('tick()'); assert.match(g.frames.at(-1), /回到原来的/); g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /已重开 10 次/);
});
test('shiny landing: a target caught with the planned shiny leaves the targets, even with no shiny after it', () => {
  const g = shinyGame(); g.adv.nodes[1].species = [333];
  g.run('tick()');
  g.state.mons.push({ id: 333, shiny: true, wk: 101 }); g.state.wildN = 102; g.adv.node = 2;
  g.run('tick()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyPicks')), []); assert.match(g.run('notice'), /抓到了异色333/);
  assert.equal(g.timers.size, 0);
});
test('shiny landing: a server tool warning during the wait stops it with the other modes', () => {
  const g = shinyGame(); g.run('tick()'); assert.equal(g.timers.size, 1);
  g.values.set('seal-pc-off', new Date().toISOString()); g.fire();
  assert.deepEqual(g.calls, []); assert.equal(g.values.has('cc-shinyAuto'), false); assert.equal(g.run('shinyAuto'), false);
});
test('back to the chapter: once steering lets go, a chapter switch, or steering on its own, goes back to the chapter it left, also after the game moved on; a move by hand or a switch turned off stays', () => {
  const setup = (stored = {}) => {
    const g = shinyGame({ stored });
    for (const ch of [0, 2]) g.ns.STORY.CHAPTERS[ch].steps[0].item = true;
    g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
    g.state.wildN = 102;   // the shiny has passed, and no other is in reach
    return g;
  };
  for (const stored of [{ 'cc-itemAuto': 'true' }, {}]) {
    const g = setup(stored);
    assert.deepEqual(JSON.parse(g.values.get('cc-landHome')), { ch: 0, to: 2, runs: 0, sw: stored['cc-itemAuto'] ? 'items' : null, who: '1:7' });
    g.run('tick()'); assert.match(g.frames.at(-1), /回到原来的/);
    g.fire(); assert.deepEqual(g.calls.at(-1), ['go', 0]);
    g.run('tick()'); assert.equal(g.values.has('cc-landHome'), false);
  }
  // The game finished that run and moved on to the next chapter: still away
  const on = setup({ 'cc-itemAuto': 'true' }); on.adv.chapter = 1; on.adv.runs = 1;
  on.run('tick()'); on.fire(); assert.deepEqual(on.calls.at(-1), ['go', 0]);
  // Hidden before going back, the game's loop is pointed at the chapter it goes back to
  const bg = setup({ 'cc-itemAuto': 'true' }); bg.run('onHide()'); assert.deepEqual(bg.adv.loops, [0]);
  for (const [stored, change] of [
    [{ 'cc-itemAuto': 'true' }, g => { g.adv.chapter = 1; }],   // moved by hand
    [{ 'cc-itemAuto': 'true' }, g => { g.run('itemAuto = false'); }],
    [{}, g => { g.run('shinyAuto = false'); }],
  ]) {
    const g = setup(stored); change(g); g.run('tick()');
    assert.equal(g.values.has('cc-landHome'), false); assert.equal(g.timers.size, 0);
  }
});
test('shiny landing: with the berry switch on and a berry held, steering plans for a battle only the berry makes shiny when it comes first', () => {
  const make = (have, plan) => {
    const g = shinyGame({ shiny: [], stored: { 'cc-berryAuto': 'true' } });
    g.ns.Game.fixedRoll = (key, n, slot) => (key === 'wild' ? plan[n] ?? 0.9 : key === 'wildcatch' ? g.rolls.catch[slot] : 0.4);
    g.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
    g.ns.Game.itemCount = (key) => (key === 'starf' ? have : 0);
    g.document.querySelector = () => ({ click() {} });
    return g;
  };
  // 101 is shiny only under the berry's doubled rate, 120 at the base rate
  const g = make(2, { 101: 0.015, 120: 0.005 });
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(landNext())')), { n: 101, mult: 2, berry: 'starf' });
  assert.equal(g.run('shinyOptions(101, 2).some((o) => o.id === 333 && o.reach && o.ok)'), true); assert.equal(g.run('shinyOptions(101).length'), 0);
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  // With no berry left the plan is the base-rate shiny, which no fresh run reaches yet
  assert.equal(make(0, { 101: 0.015, 120: 0.005 }).run('landPlan().n'), 120);
  // Too far ahead, the status names the berry
  const far = make(2, { 141: 0.015, 160: 0.005 }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /第 141 场吃了starf是异色，还要 41 场/);
});
test('shiny landing: within reach it goes ahead to the chapter of a landing still to come, holds it, starts it again when its wild battles run out, and restarts on time', () => {
  // Too far ahead, the status already names where it will go
  const far = shinyGame({ shiny: [141] }); far.run('tick()');
  assert.equal(far.timers.size, 0); assert.match(far.frames.at(-1), /还要 41 场；剩 40 场时去.*守着/);
  // 120 is 20 wild battles away: no fresh run reaches that far, but chapter 2's does once one or none are left
  const g = shinyGame({ shiny: [120] });
  g.run('tick()');
  assert.match(g.frames.at(-1), /去.*守着这只异色：333/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]); assert.equal(g.run('landRun.moves'), 0);
  // There it waits, holding the other modes back
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 120 场还要 20 场，到还差 1 场时重开：333/); assert.equal(g.run('landing != null'), true);
  // With this run's wild battles done, the chapter starts again rather than letting the game move on
  g.adv.node = 1; g.run('tick()');
  assert.match(g.frames.at(-1), /重开本章接着守/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 2]); assert.equal(g.run('landRun.moves'), 0);
  // One battle left: the restart that lands it, counted as a try
  g.state.wildN = 119; g.run('tick()');
  assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls.at(-1), ['restart', 2]); assert.equal(g.run('landRun.moves'), 1);
});
test('shiny landing: a target whose one ball needs the capture berry is steered to while one is held, and the berry is eaten in time', () => {
  const make = (have, opts) => {
    const g = shinyGame(opts), clicks = [];
    g.rolls.catch = [0.2, 0.9, 0.3, 0.1];   // the one ball needs 0.9 ** 4
    g.ns.Game.DEX[333].captureRate = 255;   // 0.6 alone, 0.9 with the berry
    g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
    g.ns.Game.itemCount = (key) => (key === 'golden-razz' ? have : 0);
    g.document.querySelector = () => ({ click() { clicks.push(1); have--; g.state.buffs.capture = { key: 'golden-razz', until: Date.now() + 3600000 }; } });
    return { g, clicks };
  };
  // None held: the target is out of reach as before
  const none = make(0).g; none.run('tick()');
  assert.equal(none.timers.size, 0); assert.match(none.frames.at(-1), /出不了抓得到的目标/);
  // One held: steering goes, and the berry is eaten first, one battle ahead
  const { g, clicks } = make(1);
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.+333/); assert.equal(g.timers.size, 2);
  g.fire(); g.fire();
  assert.equal(clicks.length, 1); assert.deepEqual(g.calls, [['go', 2]]);
  // The berry eaten covers the ball: the landing restart goes on without another
  g.run('tick()'); g.fire();
  assert.equal(clicks.length, 1); assert.deepEqual(g.calls.at(-1), ['restart', 2]);
  // A target's shiny on now with the berry not yet eaten: eaten at once, the battle left to the game
  const live = make(1, { wildN: 101, shiny: [100] });
  live.g.adv.battle = { kind: 'wild', wk: 100, enemies: [{ id: 333, level: 5, shiny: true }] };
  live.g.run('tick()');
  assert.match(live.g.frames.at(-1), /异色333出现了/); assert.equal(live.g.timers.size, 1);
  live.g.fire(); assert.equal(live.clicks.length, 1); assert.deepEqual(live.g.calls, []);
});
// With an Enigma Berry working as battle 101 starts, its draws anywhere are 444, a species the save has not caught;
// without, this run's step 2 is 1 and the forest is 333. Clicking the berry's cell in the bag eats one.
function drawGame({ have = 1, stored = {} } = {}) {
  const g = shinyGame({ stored }), clicks = [];
  g.ns.CONFIG.BUFF_BERRIES.enigma = { family: 'dex', mult: 3 };
  g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
  g.run('previewWild = (node, ch, n, bm) => ({ kind: "guess", level: 5, entries: [{ id: bm && bm.dex > 1 ? 444 : node.species?.[0] ?? 1, p: 1 }] })');
  g.run('shinyRecs = () => []');
  g.ns.Game.itemCount = (key) => (key === 'enigma' ? have : 0);
  g.document.querySelector = (sel) => (sel !== '#bag-panel .bag-cell[data-k="enigma"]' ? null : { click() {
    clicks.push(g.state.wildN); have--; g.state.buffs.dex = { key: 'enigma', until: Date.now() + 3600e3 };
  } });
  return { ...g, clicks, setHave: (k) => { have = k; } };
}
test('shiny draw berry: what the shiny is only with a berry in the bag is listed with that berry; Pick for me passes it over', () => {
  const g = drawGame();
  const rows = () => JSON.parse(g.run('JSON.stringify(shinyRows(101, 1, true).rows.map((r) => [r.id, r.draws || null]))'));
  assert.deepEqual(rows(), [[333, null], [1, null], [444, ['enigma']]]);
  g.setHave(0); assert.deepEqual(rows(), [[333, null], [1, null]]);
  // One working until the battle draws it as things are: nothing to eat
  g.setHave(1); g.state.buffs.dex = { key: 'enigma', until: Date.now() + 3600e3 };
  assert.deepEqual(rows(), [[444, null]]);
  // Pick for me takes the best-ranked one that needs no berry
  const auto = drawGame({ stored: { 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true' } });
  auto.run('shinyRecs = () => [{ target: 444, id: 444, rank: 1 }, { target: 1, id: 1, rank: 4 }]');
  auto.run('tick()');
  assert.deepEqual(JSON.parse(auto.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  assert.deepEqual(auto.clicks, []);
});
test('shiny draw berry: a pick only the berry gives has steering count on it and eat one in time, once; with none held the targets take over', () => {
  // With no pace, eaten within 5 battles of the battle
  assert.deepEqual(JSON.parse(drawGame().run('JSON.stringify(drawDue({ n: 110, w: 100, draws: ["enigma"] }))')), { key: 'enigma', n: 110, now: false, at: 105 });
  const g = drawGame();
  g.run('chooseShiny(444, 101, ["enigma", "mystery"])');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 444, who: '1:7', draws: ['enigma'] }]);
  // No place gives 444 without it: this run's step 2 does with it, and one is eaten a battle ahead
  g.run('tick()');
  assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：444/); assert.equal(g.timers.size, 1);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(drawState)')), { k: 'soon', n: 101, key: 'enigma' });
  g.fire(); assert.deepEqual(g.clicks, [100]);
  // Working until then, it is not eaten again, and the run still lands 444
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.equal(g.run('drawState'), null); assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：444/);
  // None held: the pick gives way to the targets, and nothing is eaten
  const none = drawGame({ have: 0 });
  none.run('chooseShiny(444, 101, ["enigma"])'); none.run('tick()');
  assert.match(none.frames.at(-1), /重开到.+333/); none.fire(); assert.deepEqual(none.clicks, []);
  // Steering off eats none
  const off = drawGame({ stored: { 'cc-shinyAuto': 'false' } });
  off.run('chooseShiny(444, 101, ["enigma"])'); off.run('tick()');
  assert.equal(off.timers.size, 0); assert.deepEqual(off.clicks, []);
});
test('shiny pick: the next shiny lists every species it can be where steering can still put it; a pick steers for it alone until it passes', () => {
  const g = shinyGame();
  const opts = () => JSON.parse(g.run('JSON.stringify(shinyOptions(101).map((o) => [o.id, o.reach, o.ok, o.stay != null ? "run" : "ch" + o.ch, o.places]).sort())'));
  // 101 is this run's step 2 (species 1), or a fresh cave or forest run's second wild battle; chapter 1 holds a roamer
  assert.deepEqual(opts(), [[1, true, true, 'run', 2], [333, true, true, 'ch2', 1]]);
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7' }]);
  // The pick keeps this run, where 101 is species 1, instead of moving to the target's forest
  g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：1/);
  // Picking it again drops it, and the target takes over
  g.run('chooseShiny(1, 101)'); assert.equal(g.values.has('cc-shinyChoice'), false);
  g.run('tick()'); assert.equal(g.timers.size, 1); assert.match(g.frames.at(-1), /重开到/);
  g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  // A pick is over once its battle has passed
  g.run('chooseShiny(333, 101)'); g.state.wildN = 102; g.run('tick()');
  assert.equal(g.values.has('cc-shinyChoice'), false); assert.equal(g.run('shinyChoices.length'), 0);
});
test('shiny pick: what the next shiny can be comes one row per evolution line, worth catching by default, every line on request', () => {
  const g = shinyGame();
  // A cave draw is a line in stages, 1 → 2 → 3 at 70/25/5; the forest's 333 stands alone
  g.ns.Game.PREVO = { 2: { from: 1, level: 16 }, 3: { from: 2, level: 36 } };
  Object.assign(g.ns.Game.DEX, { 2: { captureRate: 120, types: ['grass'] }, 3: { captureRate: 45, types: ['grass'] } });
  g.run('previewWild = (node) => ({ kind: "guess", level: 5, entries: (node.species?.[0] ?? 1) === 1 ? [{ id: 1, p: 0.7 }, { id: 2, p: 0.25 }, { id: 3, p: 0.05 }] : [{ id: node.species[0], p: 1 }] })');
  g.run('shinyRecs = () => []');
  const rows = (all) => JSON.parse(g.run(`JSON.stringify(shinyRows(101, 1, ${all}).rows.map((r) => [r.id, r.base, r.target, r.rec && r.rec.rank]))`));
  // Only the target's line is worth catching; all adds line 1 as its first stage, the largest share
  assert.deepEqual(rows(false), [[333, 333, 0, null]]);
  assert.deepEqual(rows(true), [[333, 333, 0, null], [1, 1, null, null]]);
  // A guide recommendation for the line's last stage makes it worth catching, after the targets
  g.run('shinyRecs = () => [{ target: 3, id: 1, rank: 7 }]');
  assert.deepEqual(rows(false), [[333, 333, 0, null], [1, 1, null, 7]]);
  // A pick comes first
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(rows(false).map((r) => r[0]), [1, 333]);
});
test('shiny pick: later shinies can be picked ahead of time, each steered for once it is next', () => {
  const g = shinyGame({ shiny: [101, 120] });
  g.run('chooseShiny(1, 120); chooseShiny(333, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 333, who: '1:7' }, { n: 120, id: 1, who: '1:7' }]);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([...landPlan().ids])')), [333]);
  g.state.wildN = 102; g.run('tick()');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify([...landPlan().ids])')), [1]);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 120, id: 1, who: '1:7' }]);
});
test('shiny pick: with the automatic pick on, a near shiny with no pick and no target in reach gets the best-ranked recommendation; a cancel holds', () => {
  const make = (stored = {}, shiny = [101]) => {
    const g = shinyGame({ shiny, stored: { 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true', ...stored } });
    g.run('shinyRecs = () => [{ target: 333, id: 333, rank: 9 }, { target: 1, id: 1, rank: 4 }]');
    return g;
  };
  const g = make(); g.run('tick()');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：1/);
  // Cancelled, that shiny gets no other pick
  g.run('chooseShiny(1, 101)');
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 0, who: '1:7' }]);
  g.run('tick()'); assert.equal(g.run('choiceFor(101)'), null); assert.equal(g.timers.size, 0);
  // A battle only the shiny berry makes shiny gets one too, with the berry switch on and a berry held
  const berry = make({ 'cc-berryAuto': 'true' }, []);
  berry.ns.Game.fixedRoll = (key, n, slot) => (key === 'wild' ? ({ 101: 0.015 })[n] ?? 0.9 : key === 'wildcatch' ? berry.rolls.catch[slot] : 0.4);
  berry.ns.CONFIG.BUFF_BERRIES.starf = { family: 'shiny', mult: 2 };
  berry.ns.Game.itemCount = (key) => (key === 'starf' ? 2 : 0);
  berry.document.querySelector = () => ({ click() {} });
  berry.run('tick()');
  assert.deepEqual(JSON.parse(berry.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  // A target in reach steers as before; a shiny still far gets nothing yet; the switch off drops what it picked
  const t = make({ 'cc-shinyPicks': '[333]' }); t.run('tick()');
  assert.equal(t.values.has('cc-shinyChoice'), false); t.fire(); assert.deepEqual(t.calls, [['go', 2]]);
  const far = make({}, [141]); far.run('tick()'); assert.equal(far.values.has('cc-shinyChoice'), false);
  const off = make(); off.run('tick()'); off.run('setShinyAutoPick(false)');
  assert.equal(off.values.has('cc-shinyChoice'), false); assert.equal(off.values.get('cc-shinyAutoPick'), 'false');
});
test('shiny pick: a pick no place can catch now gives way to the targets, kept, and takes over again once it can be caught', () => {
  // At 101 the one ball needs 0.85 ** 4: the target holds alone, the pick only after a capture berry
  const g = shinyGame();
  g.rolls.catch = [0.2, 0.85, 0.3, 0.1];
  g.ns.Game.DEX[333].captureRate = 255;   // 0.6
  g.ns.Game.DEX[1].captureRate = 200;     // 0.47, and 0.71 with the berry
  g.ns.CONFIG.BUFF_BERRIES['golden-razz'] = { family: 'capture', mult: 1.5 };
  let have = 0;
  g.ns.Game.itemCount = (key) => (key === 'golden-razz' ? have : 0);
  g.document.querySelector = () => ({ click() {} });
  g.run('chooseShiny(1, 101)');
  // No berry held: steering goes for the target instead, the pick kept
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.*333/);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7' }]);
  // One held, the pick takes over: this run's step 2 is species 1
  have = 1;
  g.run('cancelQueued(); tick()');
  assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：1/);
});
test('shiny pick: a stage the game ranks Rare is worth catching after the guide picks, its shiny owned or not; those whose shiny the save lacks first', () => {
  const g = shinyGame({ stored: { 'cc-shinyPicks': '[]' } });
  g.run('shinyRecs = () => [{ target: 333, id: 333, rank: 9 }]');
  g.ns.Game.tierOf = (id) => ({ key: id === 1 ? 'rare' : 'common' });
  const rows = () => JSON.parse(g.run('JSON.stringify(shinyRows(101, 1, false).rows.map((r) => [r.id, r.rec ? r.rec.rank : null, r.rare]))'));
  assert.deepEqual(rows(), [[333, 9, false], [1, null, true]]);
  // Its shiny caught, it stays: a shiny's stats are higher
  g.ns.Game.dexState = (id, shiny) => (shiny && id === 1 ? 'caught' : 'seen');
  assert.deepEqual(rows(), [[333, 9, false], [1, null, true]]);
  // Both Rare with no guide pick: the one whose shiny the save lacks comes first
  g.run('shinyRecs = () => []');
  g.ns.Game.tierOf = () => ({ key: 'rare' });
  assert.deepEqual(rows().map((r) => r[0]), [333, 1]);
});
// The game's clock as the look ahead moves it: the real clock stays at t0, setClock moves what Game.now(), the time of day
// and the weather read. Counted in hours from the next whole hour: night from hour 2 to 10 (the cave gives 41 then, 1
// otherwise) and rain in the forest for hours 0 and 1 (60 then, 333 otherwise); day before and after.
function laterGame(stored = {}) {
  const g = shinyGame({ stored });
  const H = 3600e3, t0 = Date.now(), base = (Math.floor(t0 / H) + 1) * H;
  let real = t0, clock = null;
  const hour = (t) => Math.floor((t - base) / H), night = (t) => hour(t) >= 2 && hour(t) < 10;
  Object.assign(g.ns.Game, { time: () => real, now: () => clock ?? real, setClock: (t) => { clock = t; } });
  Object.assign(g.ns.Game.DEX, { 41: { captureRate: 255, types: ['poison'] }, 60: { captureRate: 255, types: ['water'] } });
  Object.assign(g.ns.DAYTIME, {
    PHASES: [{ key: 'morning' }, { key: 'day' }, { key: 'night' }],
    indexAt: (d) => (night(d.getTime()) ? 2 : 1),
    phase: () => ({ key: night(g.ns.Game.now()) ? 'night' : 'day' }),
  });
  g.ns.WEATHER.current = (node) => (node?.bg === 'forest' && hour(g.ns.Game.now()) >= 0 && hour(g.ns.Game.now()) < 2 ? 'rain' : 'sun');
  g.run(`previewWild = (node) => {
    const h = Math.floor((ns.Game.now() - ${base}) / 3600000), forest = node.bg === 'forest';
    return { kind: 'guess', level: 5, entries: [{ id: forest ? (h >= 0 && h < 2 ? 60 : 333) : h >= 2 && h < 10 ? 41 : node.species?.[0] ?? 1, p: 1 }] };
  }`);
  return { ...g, base, H, clock: () => clock, setReal: (t) => { real = t; } };
}
test('shiny pick: the options add what the shiny can be at another time of day or weather in the next 24 hours, with the conditions and when', () => {
  const g = laterGame();
  const later = JSON.parse(g.run(`JSON.stringify(shinyLater(101).map((o) => [o.id, o.stay != null ? 'run' : o.ch, o.keys, (o.at - ${g.base}) / ${g.H}, o.until == null ? null : (o.until - ${g.base}) / ${g.H}, o.places]).sort((a, b) => a[0] - b[0]))`));
  // 41 at night in the cave, a fresh run or this run's step 2 (chapter 1 holds a roamer); 60 while the forest rains, by
  // day only; the hours like now add nothing
  assert.deepEqual(later, [[41, 0, ['night'], 2, 10, 2], [60, 2, ['rain'], 0, 2, 1]]);
  assert.equal(g.clock(), null);
  // After the lines caught now, those caught later, earliest first; without later, as before
  const rows = (later) => JSON.parse(g.run(`JSON.stringify(shinyRows(101, 1, true, ${later}).rows.map((r) => [r.id, r.keys || null]))`));
  assert.deepEqual(rows(true), [[333, null], [1, null], [60, ['rain']], [41, ['night']]]);
  assert.deepEqual(rows(false), [[333, null], [1, null]]);
});
test('shiny pick: a draw berry working now counts in the next 24 hours only until it runs out, which is a moment of its own', () => {
  const g = laterGame();
  g.ns.CONFIG.BUFF_BERRIES.enigma = { family: 'dex', mult: 3 };
  g.ns.Game.DEX[444] = { captureRate: 255, types: ['normal'] };
  g.run(`previewWild = ((draw) => (node, ch, n, bm) => (bm && bm.dex > 1 ? { kind: 'guess', level: 5, entries: [{ id: 444, p: 1 }] } : draw(node)))(previewWild)`);
  // Working until half past the first hour: the forest's rain then gives 60, the cave by day 1
  g.state.buffs.dex = { key: 'enigma', until: g.base + 1.5 * g.H };
  const later = JSON.parse(g.run(`JSON.stringify(shinyLater(101).filter((o) => o.id === 1 || o.id === 60).map((o) => [o.id, (o.at - ${g.base}) / ${g.H}]).sort((a, b) => a[0] - b[0]))`));
  assert.deepEqual(later, [[1, 1.5], [60, 1.5]]);
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(shinyRows(101, 1, true, false).rows.map((r) => r.id))')), [444]);
});
test('shiny pick: one the shiny can be only later is never picked for you; picked, the targets steer until its time comes, then it takes over', () => {
  const auto = laterGame({ 'cc-shinyPicks': '[]', 'cc-shinyAutoPick': 'true' });
  auto.run('shinyRecs = () => [{ target: 41, id: 41, rank: 1 }, { target: 1, id: 1, rank: 4 }]');
  auto.run('tick()');
  assert.deepEqual(JSON.parse(auto.values.get('cc-shinyChoice')), [{ n: 101, id: 1, who: '1:7', auto: true }]);
  const g = laterGame();
  g.run('chooseShiny(41, 101)');
  g.run('tick()');
  assert.match(g.frames.at(-1), /重开到.*333/);
  assert.deepEqual(JSON.parse(g.values.get('cc-shinyChoice')), [{ n: 101, id: 41, who: '1:7' }]);
  // Night: this run's step 2 is 41
  g.setReal(g.base + 3 * g.H);
  g.run('cancelQueued(); tick()');
  assert.match(g.frames.at(-1), /第 101 场在本轮第 2 步：41/);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));
test('background: a loop backup is restored only for the same trainer and untouched hunt loops', async () => {
  const hidden = () => { const g = game(); g.state.trainer = { since: 1, id: 2 }; g.run('tick(); onHide()'); assert.deepEqual(g.adv.loops, [0]); return g; };
  const restore = async (g) => { g.run('restoreLoops()'); g.fire(); await settle(); assert.equal(g.values.has('cc-loopsBackup'), false); };
  let g = hidden(); await restore(g); assert.deepEqual(g.adv.loops, [2]);
  g = hidden(); g.adv.loops = [0, 1]; await restore(g); assert.deepEqual(g.adv.loops, [0, 1]);
  g = hidden(); g.state.trainer = { since: 3, id: 4 }; await restore(g); assert.deepEqual(g.adv.loops, [0]);
});
test('background: a v2.7.0 loop backup is restored only while a single hunt loop is set', async () => {
  for (const [loops, want] of [[[0], [2]], [[0, 1], [0, 1]]]) {
    const g = game({ stored: { 'cc-loopsBackup': '[2]' } }); g.adv.loops = loops;
    g.run('restoreLoops()'); g.fire(); await settle();
    assert.deepEqual(g.adv.loops, want); assert.equal(g.values.has('cc-loopsBackup'), false);
  }
});
test('background: ordinary and League loop keys survive both restoration and warning shutdown', async () => {
  for (const warning of [false, true]) {
    const g = game();
    g.ns.STORY.CHAPTERS.push({ league: true, reg: 'kanto' }, { league: true, reg: 'johto' });
    const loops = [2, 'L', 'L:johto']; g.adv.loops = [...loops];
    g.run('onHide()'); assert.deepEqual(g.adv.loops, [0]);
    if (warning) { g.state.toolWarn = {}; g.run('tick()'); }
    else { const restored = g.run('restoreLoops()'); g.fire(); await restored; }
    assert.deepEqual(g.adv.loops, loops); assert.equal(g.values.has('cc-loopsBackup'), false);
  }
});
test('background: a failed backup write leaves all user loops untouched', () => {
  const g = game(); g.adv.loops = [1, 2];
  g.run('localStorage.setItem = () => { throw new Error("quota"); }; onHide()');
  assert.deepEqual(g.adv.loops, [1, 2]); assert.deepEqual(g.calls, []);
  assert.equal(g.values.has('cc-loopsBackup'), false);
});
test('background: a lost game lock blocks handoff and leaves a shared backup for the active tab', async () => {
  const old = game(), active = game();
  old.adv.loops = [1, 2]; old.run('onHide()'); old.calls.length = 0;
  const backup = old.values.get('cc-loopsBackup');
  active.adv.loops = [...old.adv.loops];
  Object.assign(active.run('localStorage'), {
    getItem: k => old.values.get(k) ?? null,
    setItem: (k, v) => old.values.set(k, String(v)), removeItem: k => old.values.delete(k),
  });
  old.ns.TabLock.lost = true;
  old.run('tick(); onHide()'); await old.run('restoreLoops()');
  assert.deepEqual(old.calls, []); assert.equal(old.timers.size, 0);
  assert.equal(old.values.get('cc-loopsBackup'), backup);
  const restored = active.run('restoreLoops()'); active.fire(); await restored;
  assert.deepEqual(active.adv.loops, [1, 2]); assert.equal(old.values.has('cc-loopsBackup'), false);
  const displaced = game(); displaced.ns.TabLock.lost = true; displaced.run('onHide()');
  assert.deepEqual(displaced.adv.loops, [2]); assert.equal(displaced.values.has('cc-loopsBackup'), false);
});
test('background: losing the game lock while waiting for catch-up preserves the backup', async () => {
  const g = game(); g.run('onHide()'); const backup = g.values.get('cc-loopsBackup'); g.calls.length = 0;
  g.ns.CatchUp.busy = true;
  const restored = g.run('restoreLoops()'); g.fire(); await settle();
  g.ns.TabLock.lost = true; g.fire(); await restored;
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(g.calls, []);
  assert.equal(g.values.get('cc-loopsBackup'), backup); assert.equal(g.run('restoring'), false);
});
test('server tool warning: a displaced tab stops without changing loops or consuming the active tab backup', () => {
  const g = game(); g.run('onHide()'); const backup = g.values.get('cc-loopsBackup'); g.calls.length = 0;
  g.ns.TabLock.lost = true; g.state.toolWarn = {}; g.run('tick()');
  assert.equal(g.run('off'), true); assert.equal(g.values.has('seal-pc-off'), true);
  assert.deepEqual(g.adv.loops, [0]); assert.equal(g.values.get('cc-loopsBackup'), backup);
  g.fire(); assert.deepEqual(g.calls, []);
});
test('stored settings: malformed values fall back instead of driving replays or markup', () => {
  const g = game({ stored: {
    'cc-extraMin': '"x"', 'cc-extraMax': '{}', 'cc-picks': '5', 'cc-queue': '{"id":1}', 'cc-lang': '"constructor"',
    'cc-tab': '"__proto__"', 'cc-shinyView': '"\\" onfocus=\\"x"', 'cc-auto': '"false"',
  } });
  assert.deepEqual(Array.from(g.run('[extraMin, extraMax, lang, tab, shinyView, auto, picks.size, queue.length]')),
    [0, 2, 'zh', 'chapter', 'wild', false, 0, 0]);
  // Tabs merged away open where their content went
  for (const [saved, want] of [['roam', ['queue', 'wild']], ['eggs', ['shiny', 'eggs']]]) {
    assert.deepEqual(Array.from(game({ stored: { 'cc-tab': JSON.stringify(saved) } }).run('[tab, shinyView]')), want);
  }
  const h = game({ queueMode: true, stored: { 'cc-queue': '[529,"x",{"id":"25","reg":"unova"},{"id":3},null]' } });
  assert.deepEqual(JSON.parse(h.run('JSON.stringify(queue.map((e) => typeof e === "object" ? e.id : e))')), [529, 25]);
});
test('markup helpers: unknown phenomenon kinds and non-numeric ids add no attributes', () => {
  const g = game();
  assert.match(g.run('phIcon("dust")'), /phenom-dust\.svg/);
  assert.equal(g.run(`phIcon('x" onerror="alert(1)')`), '');
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('  const spr = '), source.indexOf('  // ---------- UI ----------')), ctx);
  assert.match(vm.runInContext('spr(25)', ctx), /assets\/pokemon\/25\.png/);
  assert.equal(vm.runInContext(`spr('1" onerror="alert(1)')`, ctx), '');
});
test('module capture never throws into the game freeze call', () => {
  const hook = source.slice(source.indexOf('  let NS = null, listening = true;'), source.indexOf('  // ---------- Text ----------'));
  const ctx = vm.createContext({ localStorage: { getItem: () => null }, window: {} });
  vm.runInContext(`${hook}; globalThis.captured = () => NS;`, ctx);
  const freeze = vm.runInContext('Object.freeze', ctx);
  const hostile = vm.runInContext('new Proxy({}, { has() { throw new Error("hostile"); } })', ctx);
  assert.equal(freeze(hostile), hostile);
  const ns = vm.runInContext('({ STORY: {}, Adventure: {}, Game: {}, DAYTIME: {}, WEATHER: {} })', ctx);
  freeze(ns); assert.equal(vm.runInContext('captured()', ctx), ns);
});
test('names: language files are fetched only from the game origin, even when caching fails', async () => {
  const names = source.slice(source.indexOf('  // ---------- Pokémon names,'), source.indexOf('  // ---------- Static sprites'));
  for (const [file, fetches] of [['https://evil.example/bundle/lang-en.1.js', 0], ['https://pokecatch-online.app/bundle/lang-en.1.js', 1]]) {
    const fetched = [];
    const ctx = vm.createContext({
      URL, lang: 'en', window: { LANG_FILES: { en: [file] } },
      location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
      localStorage: { getItem: () => null, setItem: () => { throw new Error('quota'); } },
      fetch: async (url) => { fetched.push(url); return { text: async () => 'pokemon:{25:["Pikachu"]}' }; },
    });
    vm.runInContext(names, ctx);
    await vm.runInContext('loadNames("en")', ctx);
    assert.equal(fetched.length, fetches);
    assert.equal(vm.runInContext('rawName(25)', ctx), fetches ? 'Pikachu' : '#25');
  }
});
test('names: a form goes by its own name as the game writes it, not by its species', () => {
  const names = source.slice(source.indexOf('  // ---------- Pokémon names,'), source.indexOf('  // ---------- Static sprites'));
  const pokemon = { 646: ['酋雷姆'], 641: ['龙卷云'], 648: ['美洛耶塔'], 493: ['阿尔宙斯'], 201: ['未知图腾'], 25: ['皮卡丘'] };
  const ctx = vm.createContext({
    lang: 'zh', T: () => ({ typeNames: { water: '水' } }),
    window: { I18N_DATA: { 'zh-Hans': { pokemon } }, I18N: { 'zh-Hans': { 'Kyurem Noir': '暗黑酋雷姆', 'Forme Totémique': '灵兽形态' } } },
    NS: {
      FORMS: {
        LIST: [{ id: 64601, base: 646, form: 'Kyurem Noir', full: true }, { id: 64101, base: 641, form: 'Forme Totémique' }, { id: 64801, base: 648, form: 'Forme Danse' }, { id: 49302, base: 493, form: 'Eau', plate: 'water' }],
        // The game's own label, in the game's language: used when this language's pack has none
        label: (id) => ({ 64801: '舞步形态' }[id] || null),
      },
      UNOWN: { letterOf: (id) => (id === 20102 ? 'C' : null) },
      Game: { DEX: { 90025: { num: 25 } } },
    },
  });
  vm.runInContext(names, ctx);
  vm.runInContext('loadNames("zh")', ctx);
  const name = (id) => vm.runInContext(`rawName(${id})`, ctx);
  assert.deepEqual([646, 64601, 64101, 64801, 49302, 20102, 90025].map(name), ['酋雷姆', '暗黑酋雷姆', '龙卷云 (灵兽形态)', '美洛耶塔 (舞步形态)', '阿尔宙斯 (水)', '未知图腾 C', '皮卡丘']);
});
test('names: in a language the game has not loaded, form labels come from its pack, fetched once and kept', async () => {
  const names = source.slice(source.indexOf('  // ---------- Pokémon names,'), source.indexOf('  // ---------- Static sprites'));
  // A pack with names enough to be kept (a cache of 100 or fewer is taken for a broken one)
  const mons = { ...Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i + 1, `Mon ${i + 1}`])), 641: 'Tornadus', 646: 'Kyurem' };
  const pack = `window.I18N_DATA["en"]={pokemon:{${Object.entries(mons).map(([id, n]) => `${id}:["${n}"]`).join(',')}}};(window.I18N=window.I18N||{})["en"]={"Forme Totémique":"Therian Forme","Kyurem Noir":"Black Kyurem"};`;
  const kept = new Map(), fetched = [];
  const page = () => {
    const ctx = vm.createContext({
      URL, lang: 'en', T: () => ({ typeNames: {} }), window: { LANG_FILES: { en: ['https://pokecatch-online.app/bundle/lang-en.1.js'] } },
      location: { href: 'https://pokecatch-online.app/', origin: 'https://pokecatch-online.app' },
      localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) },
      fetch: async (url) => { fetched.push(url); return { text: async () => pack }; },
      // The game plays in Chinese: its own labels are not this language's
      NS: { FORMS: { LIST: [{ id: 64601, base: 646, form: 'Kyurem Noir', full: true }, { id: 64101, base: 641, form: 'Forme Totémique' }], label: () => '灵兽形态' } },
    });
    vm.runInContext(names, ctx);
    return ctx;
  };
  for (const n of [1, 1]) {
    const ctx = page();
    await vm.runInContext('loadNames("en")', ctx);
    assert.deepEqual([64101, 64601].map((id) => vm.runInContext(`rawName(${id})`, ctx)), ['Tornadus (Therian Forme)', 'Black Kyurem']);
    assert.equal(fetched.length, n);
  }
});

// ---------- Game Corner ----------
// Reel stops (by reel) for each outcome; worked out by hand from the reel strips: lose pays on none of the five lines,
// seven and bar fill their middle line only, sevenTop the top line only, topBerries starts the top line with two
// berries, pikas fills the middle line with Pikachu, kokis starts the middle line with two Shellder
const SLOT_STOPS = { lose: [2, 5, 0], seven: [9, 1, 0], bar: [4, 8, 5], sevenTop: [0, 2, 1], topBerries: [1, 4, 0], pikas: [3, 5, 4], kokis: [2, 2, 1] };
function slotGame(plans) {
  const g = game();
  g.state.casino = { n: { sq: { '50x3': 7 } } };
  g.rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => {
    g.rolls.push([key, n, slot]);
    const [seq, i] = String(n).split(':');
    return (SLOT_STOPS[plans[seq]?.[+i] || 'lose'][slot] + 0.5) / 20;
  };
  return g;
}
test('slots: each bet reads its own count and sequence; jackpots and the next three of another kind count from the next spin', () => {
  const g = slotGame({ '50x3': { 8: 'topBerries', 9: 'bar', 10: 'pikas', 11: 'seven' } });
  const before = JSON.stringify(g.state);
  const f = g.run('slotForecast("50x3")');
  assert.equal(f.from, 7);
  // The two berries at spin 2 pay, but a small win needs three of a kind
  assert.deepEqual([{ ...f.bar }, { ...f.seven }, { ...f.small }], [{ at: 3 }, { at: 5 }, { at: 4, pay: 15, kind: 'pika' }]);
  assert.deepEqual(g.rolls.slice(0, 3), [['slot', '50x3:7', 0], ['slot', '50x3:7', 1], ['slot', '50x3:7', 2]]);
  assert.ok(g.rolls.every(([key, n]) => key === 'slot' && /^50x3:\d+$/.test(n)));
  // Kept until the count moves; then it starts from the new count
  const n = g.rolls.length;
  g.run('slotForecast("50x3")');
  assert.equal(g.rolls.length, n);
  g.state.casino.n.sq['50x3'] = 10;
  const later = g.run('slotForecast("50x3")');
  assert.deepEqual([{ ...later.seven }, { ...later.small }], [{ at: 2 }, { at: 1, pay: 15, kind: 'pika' }]);
  assert.equal(later.bar, null);   // none within the scan bound
  // 777 is three of a kind too, but no small win
  g.state.casino.n.sq['50x3'] = 11;
  const last = g.run('slotForecast("50x3")');
  assert.deepEqual([{ ...last.seven }, last.small], [{ at: 1 }, null]);
  // Every bet plays tier 3; another bet has its own count, from 0 when the save has none
  assert.equal(g.run('slotKey(250)'), '250x3');
  assert.equal(g.run('slotForecast(slotKey(5)).from'), 0);
  assert.equal(JSON.stringify(g.state), before.replace('"50x3":7', '"50x3":11'));
});
test('slots: 777, BAR or three of another kind on any of the five lines, naming that kind; a spin pays each line of three, or of two berries or Shellder starting it', () => {
  const g = slotGame({ '1x3': { 0: 'sevenTop', 1: 'topBerries', 2: 'bar', 3: 'pikas', 4: 'kokis' } });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => { const s = g.run(`slotSpin("1x3", ${i})`); return [s.seven, s.bar, s.kind, s.pay]; }),
    [[true, false, null, 220], [false, false, null, 2], [false, true, null, 66], [false, false, 'pika', 15], [false, false, null, 1], [false, false, null, 0]]);
});
test('drops: what came in since the chapter started, the team\'s EXP across level-ups, and another chapter starts over', () => {
  const g = game();
  g.state.stats = { battles: 10, caught: 2, hatched: 1, earned: 500, coinIn: 4, itemIn: { 'poke-ball': 3 } };
  g.state.team = ['a', 'b'];
  g.state.mons = [{ uid: 'a', id: 4, level: 5, xp: 10 }, { uid: 'b', id: 7, level: 100, xp: 0 }, { uid: 'c', id: 1, level: 3, xp: 0 }];
  g.ns.Game.xpForNext = (level) => level * 10;
  // Time away the game has not played yet belongs to before the start
  g.state.lastTick = Date.now() - 5 * 60000;
  g.run('trackDrops()');
  assert.equal(g.run('dropGains()'), null);
  g.state.lastTick = Date.now();
  g.run('trackDrops()');
  const zero = g.run('dropGains()');
  assert.deepEqual([zero.battles, zero.caught, zero.earned, zero.xp, zero.items.length], [0, 0, 0, 0, 0]);
  // Three battles, a catch, 120 ₽, two balls and a berry; the starter goes from level 5 (10 of 50) to 7 (4 of 70),
  // and a Pokémon outside the team levelling counts for nothing
  Object.assign(g.state.stats, { battles: 13, caught: 3, earned: 620, itemIn: { 'poke-ball': 5, 'berry-oran': 1 } });
  Object.assign(g.state.mons[0], { level: 7, xp: 4 });
  g.state.mons[2].level = 9;
  g.run('trackDrops()');
  const got = g.run('dropGains()');
  assert.deepEqual([got.battles, got.caught, got.hatched, got.earned, got.coinIn, got.xp], [3, 1, 0, 120, 0, 40 + 60 + 4]);
  assert.deepEqual(Array.from(got.items, ([id, n]) => [id, n]), [['poke-ball', 2], ['berry-oran', 1]]);
  assert.equal(JSON.parse(g.values.get('cc-drops')).xp, 104);
  g.adv.chapter = 1;
  g.run('trackDrops()');
  const fresh = g.run('dropGains()');
  assert.deepEqual([fresh.battles, fresh.earned, fresh.xp, fresh.items.length], [0, 0, 0, 0]);
});
test('drops: a reload carries on, a counter the game started over counts from nought, a member joining counts from then', () => {
  const g = game();
  g.state.stats = { battles: 50, earned: 1000, itemIn: { 'poke-ball': 9 } };
  g.state.team = ['a'];
  g.state.mons = [{ uid: 'a', id: 4, level: 10, xp: 0 }, { uid: 'b', id: 7, level: 20, xp: 5 }];
  g.ns.Game.xpForNext = () => 100;
  g.run('trackDrops()');
  g.state.stats.battles = 52;
  g.state.mons[0].xp = 30;
  g.run('trackDrops()');
  const h = game({ stored: { 'cc-drops': g.values.get('cc-drops') } });
  Object.assign(h.state, { stats: { battles: 55, earned: 300, itemIn: { 'poke-ball': 2 } }, team: ['a', 'b'],
    mons: [{ uid: 'a', id: 4, level: 11, xp: 10 }, { uid: 'b', id: 7, level: 20, xp: 5 }] });
  h.ns.Game.xpForNext = () => 100;
  h.run('trackDrops()');
  const got = h.run('dropGains()');
  assert.deepEqual([got.battles, got.earned, got.xp, Array.from(got.items, ([id, n]) => [id, n])], [5, 300, 30 + 80, [['poke-ball', 2]]]);
  h.state.mons[1].xp = 25;
  h.run('trackDrops()');
  assert.equal(h.run('dropGains().xp'), 130);
});
test('pachinko: box prizes follow the box count, the shop\'s stones and its largest candy', () => {
  const g = game();
  g.state.casino = { shotN: 246, n: { mys: 46 } };
  g.ns.CONFIG.EXP_CANDIES = { 'exp-candy-s': {}, 'exp-candy-m': {}, 'exp-candy-xl': {}, 'exp-candy-big': {} };
  let xl = false;
  g.ns.Game.shopStones = () => ['fire-stone', 'water-stone'];
  g.ns.Game.shopUnlocked = ({ id }) => id === 'exp-candy-s' || id === 'exp-candy-m' || (xl && id === 'exp-candy-xl');
  const table = { 46: 0.10, 47: 0.95, 48: 0.80, 49: 0.958, 50: 0.99, 51: 0.97 };
  const rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => { rolls.push([key, n, slot]); return slot ? 0.6 : table[n] ?? 0.30; };
  const before = JSON.stringify(g.state);
  let f = g.run('pachiForecast()');
  assert.equal(f.shots, 246); assert.equal(f.boxes, 46);
  assert.deepEqual(Array.from(f.next.slice(0, 6), (b) => ({ ...b })), [
    { at: 1, id: 'exp-candy-s', stone: false, top: false },
    { at: 2, id: 'rare-candy', stone: false, top: true },
    { at: 3, id: 'water-stone', stone: true, top: false },
    { at: 4, id: 'exp-candy-m', stone: false, top: false },   // an XL candy the shop does not sell yet comes as M
    { at: 5, id: 'belue-berry', stone: false, top: true },
    { at: 6, id: 'starf-berry', stone: false, top: true },
  ]);
  assert.equal(f.next.length, 30); assert.equal(f.next[6].id, 'berry-oran');
  assert.deepEqual(Array.from(f.top, (b) => [b.at, b.id]), [[2, 'rare-candy'], [5, 'belue-berry'], [6, 'starf-berry']]);
  assert.ok(rolls.every(([key, n, slot]) => key === 'mys' && n >= 46 && (slot === 0 || n === 48)));
  const n = rolls.length;
  g.run('pachiForecast()');
  assert.equal(rolls.length, n);
  xl = true;   // the shop starts selling XL candies
  assert.deepEqual({ ...g.run('pachiForecast()').next[3] }, { at: 4, id: 'exp-candy-xl', stone: false, top: true });
  g.state.casino.n.mys = 47;
  f = g.run('pachiForecast()');
  assert.equal(f.next[0].id, 'rare-candy');
  assert.equal(JSON.stringify(g.state), before.replace('"mys":46', '"mys":47'));
});

// ---------- Eggs ----------
// The game's fixedRoll(key, n, slot): its cyrb53-style hash of `${since}:${id}|${key}|${n}|${slot}`, in [0, 1)
function eggHash01(str) {
  const SEED = [24348, 41597, 15337, 49222];
  let a = 1779033703 ^ ((SEED[0] << 16) | SEED[1]), b = 3144134277 ^ ((SEED[2] << 16) | SEED[3]);
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)) / 9007199254740992;
}
function eggGame(mons, { linked = false, patch = () => {}, stored = {} } = {}) {
  const g = game({ stored: { ...stored, ...(linked ? { 'pokecatch-cloud-user': 'test' } : {}) } });
  // baseId lives in the names section, outside the evaluated slice; a global property never shadows a real binding
  g.run('globalThis.baseId ??= (id) => (id >= 10000 ? Math.floor(id / 100) : id)');
  Object.assign(g.state, { trainer: { since: 1, id: 2 }, pension: { mons: mons.map((mon) => ({ mon })), laid: 5, bx: 1 } });
  patch(g.state);
  g.rolls = [];
  g.ns.Game.fixedRoll = (key, n, slot = 0) => { g.rolls.push([key, n, slot]); return eggHash01(`${g.state.trainer?.since}:${g.state.trainer?.id}|${key}|${n}|${slot}`); };
  return g;
}
const eggSaveText = (g) => JSON.stringify(g.state);
test('eggs: rolls come from fixedRoll("egg", k, slot) on the live save', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }]);
  g.run('var eggSt = eggRead()');
  assert.equal(g.run('eggSt.roll(9, 1)'), eggHash01('1:2|egg|9|1'));
  assert.equal(g.run('eggSt.roll(9)'), eggHash01('1:2|egg|9|0'));
  assert.deepEqual(g.rolls, [['egg', 9, 1], ['egg', 9, 0]]);
  g.state.pension.laid = 7;
  assert.equal(g.run('eggRead().next'), 7);
});
test('eggs: only the first saved Ditto is the breeder; a second Ditto can lay Ditto eggs', () => {
  const g = eggGame([{ id: 132, uid: 'first' }, { id: 132, uid: 'second', shiny: true }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.uid), ['second']);
  assert.equal(g.run('eggSpeciesOf(eggRead(), eggParentAt(eggRead(), 5).id)'), 132);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : .1');
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), true);    // shiny parent 1/16, berry x2 on the next egg
  assert.equal(g.run('eggWillBeShiny(eggSt, 6)'), false);
});
test('eggs: saved order changes which Ditto contributes the shiny parent rate', () => {
  const g = eggGame([{ id: 132, uid: 'shiny', shiny: true }, { id: 132, uid: 'plain' }, { id: 6, uid: 'charizard' }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.uid), ['plain', 'charizard']);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : .01');
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), false);
});
test('eggs: a lone Ditto, noEgg and prohibited species cannot become a parent', () => {
  const g = eggGame([{ id: 132, uid: 'first' }, { id: 132, uid: 'blocked', noEgg: true }, { id: 137, uid: 'porygon' }]);
  assert.deepEqual(Array.from(g.run('eggRead().parents')), []);
  const v = g.run('eggView()');
  assert.equal(v.noParent, true); assert.equal(v.nextEgg, null); assert.equal(v.nextShiny, null);
  assert.equal(v.upcoming.length, 0);
});
test('eggs: quest parents require the saved quest reward, not dex ownership or shiny status', () => {
  for (const gifts of [undefined, {}, { spiritomb: 0, 'rotom-tv': 0 }]) {
    const g = eggGame([{ id: 132 }, { id: 442, shiny: true }, { id: 479, shiny: true }], { patch: (s) => { s.adv.gifts = gifts; s.dex = { 442: 1, 479: 1 }; } });
    assert.deepEqual(Array.from(g.run('eggRead().parents')), []);
  }
  for (const shiny of [false, true]) {
    const g = eggGame([{ id: 132 }, { id: 442, shiny }, { id: 479, shiny }], { patch: (s) => { s.adv.gifts = { spiritomb: 1, 'rotom-tv': 1 }; } });
    assert.deepEqual(Array.from(g.run('eggRead().parents'), (m) => m.id), [442, 479]);
  }
});
test('eggs: each Rotom appliance needs its own quest and the base Rotom quest, and keeps its egg form', () => {
  for (const [i, quest] of ['rotom-heat', 'rotom-wash', 'rotom-frost', 'rotom-fan', 'rotom-mow'].entries()) {
    const id = 47901 + i;
    for (const gifts of [{}, { [quest]: 1 }, { 'rotom-tv': 1 }, { 'rotom-tv': 1, [quest]: 1 }]) {
      const g = eggGame([{ id: 132 }, { id, shiny: true }], { patch: (s) => { s.adv.gifts = gifts; } });
      assert.equal(g.run('eggRead().parents.length'), gifts[quest] && gifts['rotom-tv'] ? 1 : 0);
      assert.equal(g.run(`eggSpeciesOf(eggRead(), ${id})`), id);
    }
  }
});
test('eggs: quest completion never overrides an individual noEgg or unrelated species restrictions', () => {
  const g = eggGame([{ id: 132 }, { id: 442, noEgg: true }, { id: 47901, noEgg: true }, ...[137, 233, 474, 556, 150].map((id) => ({ id }))],
    { patch: (s) => { s.adv.gifts = { spiritomb: 1, 'rotom-tv': 1, 'rotom-heat': 1 }; } });
  assert.deepEqual(Array.from(g.run('eggRead().parents')), []);
});
test('eggs: form eggs, LAYS and pre-evolutions follow the regions the trainer has opened', () => {
  const g = eggGame([{ id: 132 }]);
  g.run('var eggSt = eggRead()');
  assert.equal(g.run('eggSpeciesOf(eggSt, 41302)'), 41202);   // Wormadam form lays its Burmy form
  assert.equal(g.run('eggSpeciesOf(eggSt, 58602)'), 58502);
  assert.equal(g.run('eggSpeciesOf(eggSt, 490)'), 489);       // Manaphy lays Phione
  assert.equal(g.run('eggSpeciesOf(eggSt, 26)'), 25);         // Pichu (Johto) is not open yet
  g.state.travel = { to: ['johto'] };
  assert.equal(g.run('eggSpeciesOf(eggRead(), 26)'), 172);
  assert.equal(g.run('eggCanLay({ id: 150 }, null, {})'), false);
  assert.equal(g.run('eggCanLay({ id: 490 }, null, {})'), true);
});
test('eggs: berry charges double the rate only for the next bx eggs', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }], { patch: (s) => { s.pension.bx = 2; } });
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? 0 : 1.5 / 512');
  assert.deepEqual([5, 6, 7].map((k) => g.run(`eggWillBeShiny(eggSt, ${k})`)), [true, true, false]);
  assert.equal(g.run('eggRateOf(2, 1)'), 1 / 8);
  assert.equal(g.run('eggRateOf(1, 0)'), 0.1);
  assert.equal(g.run('eggRateOf(0, 0)'), 1 / 512);
});
test('eggs: new quest parents change future parent slots and rates, not laid eggs or samples, and the save is untouched', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }, { id: 442, shiny: true }], { linked: true, patch: (s) => {
    s.adv.gifts = { spiritomb: 1 };
    s.mons = [{ uid: 'hatched', id: 442, ek: 5, esp: 2, ebx: 1, es: 0, shiny: true }];
  } });
  const before = eggSaveText(g);
  g.run('var eggSt = eggRead(); eggSt.roll = (k, slot) => slot ? .75 : .1');
  assert.deepEqual(Array.from(g.run('eggSt.parents'), (m) => m.id), [6, 442]);
  assert.equal(g.run('eggParentAt(eggSt, 5).id'), 442);
  assert.equal(g.run('eggWillBeShiny(eggSt, 5)'), true);
  assert.equal(g.run('eggWillBeShiny(eggSt, 6)'), false);
  assert.equal(g.run('eggFormulaShiny(eggSt, { k: 5 })'), false);
  assert.equal(g.run('eggResult(eggSt, { k: 5, sp: 2, bx: 1 })'), null);
  assert.equal(g.run('eggResult(eggSt, { k: 5, sp: 2, bx: 1, so: 0 })'), false);
  assert.equal(g.run('eggCheckSamples(eggSt)'), 0);
  assert.equal(g.run('Object.keys(eggLoadCheck().by[eggSt.me]).length'), 1);
  g.run('eggView()');
  assert.equal(eggSaveText(g), before);
});
test('eggs: server results override local predictions and linked unsettled eggs stay unknown', () => {
  const g = eggGame([{ id: 132 }, { id: 132, shiny: true }], { linked: true });
  g.run('var eggSt = eggRead(); eggSt.roll = () => 0');
  assert.equal(g.run('eggResult(eggSt, { k: 5 })'), null);
  assert.equal(g.run('eggResult(eggSt, { k: 5, so: 0 })'), false);
  assert.equal(g.run('eggResult(eggSt, { k: 5, so: 1 })'), true);
  assert.equal(g.run('eggResult(eggSt, { k: 5, shiny: true })'), true);
  // Unlinked, the formula settles a numbered egg; an unnumbered one rolls on a hash the game does not expose
  const u = eggGame([{ id: 132 }, { id: 6 }]);
  u.run('var eggSt = eggRead(); eggSt.roll = () => 0');
  assert.equal(u.run('eggResult(eggSt, { k: 5 })'), true);
  assert.equal(u.run('eggResult(eggSt, { uid: "old" })'), null);
});
test('eggs: malformed save entries are dropped before they reach the tab or its loops', () => {
  const g = eggGame([{ id: '6" onerror="x' }, { id: 6, uid: 'ok' }, null], { patch: (s) => {
    s.pension.eggs = [{ id: '1" onerror="x', k: 1 }, { id: 25, k: '<img src=x onerror=alert(1)>', hatchAt: 'x' }, null];
    s.pension.laid = 2 ** 60;
    s.pension.bx = 'lots';
    s.stats = { hatched: 4 };
    Object.assign(s, { travel: { to: 5 }, link: { to: '__proto__' }, mons: 'x', under: { slots: {} }, mktOut: 7 });
  } });
  g.run('var eggSt = eggRead()');
  assert.deepEqual(Array.from(g.run('eggSt.eggs'), (e) => e.id), [25]);
  assert.deepEqual(Array.from(g.run('eggSt.parents'), (m) => m.uid), ['ok']);
  assert.equal(g.run('eggSt.next'), 7);   // hatched plus every saved egg entry, as the game counts them
  assert.equal(g.run('eggSt.isOpen(25)'), true);
  assert.doesNotThrow(() => g.run('eggCheckSamples(eggSt)'));
  assert.equal(g.run(`eggFindNext(eggSt, () => false, 1, ${Number.MAX_SAFE_INTEGER - 5}, 100).length`), 0);
  const v = g.run('eggView()');
  assert.deepEqual(JSON.parse(JSON.stringify(v.incubator)), [{ k: null, id: 25, left: 0, ready: true, pct: 100, shiny: null, guess: null }]);
  assert.equal(v.charges, 0); assert.equal(v.hatched, 4); assert.equal(v.next, 7);
});
test('eggs: no save gives null; the next-shiny search stops at its bound', () => {
  const g = eggGame([{ id: 132 }, { id: 6 }]);
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : 0.99);
  const v = g.run('eggView()');
  assert.equal(v.nextEgg.shiny, false); assert.equal(v.nextShiny, false);
  assert.equal(v.upcoming.length, 20); assert.ok(v.upcoming.every((e) => e.parent === 6 && e.species === 4 && e.shiny === false));
  g.ns.Game.S = null;
  assert.equal(g.run('eggView()'), null);
});
test('eggs: the view lists the incubator, the next egg, the next shiny and the next 20', () => {
  const now = Date.now();
  const g = eggGame([{ id: 132 }, { id: 6, shiny: true }], { patch: (s) => {
    s.pension.eggs = [{ id: 4, k: 3, laidAt: now - 1800e3, hatchAt: now + 1800e3 }, { id: 4, k: 4, so: 1, laidAt: now - 7200e3, hatchAt: now - 1 }];
  } });
  // A parent roll of 0 picks the only parent, Charizard; egg 8 is the first one under the shiny-parent rate
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : n === 8 ? 0.01 : 0.5);
  const v = g.run('eggView()');
  assert.equal(v.linked, false); assert.equal(v.predOff, false); assert.equal(v.charges, 1);
  const [a, b] = v.incubator;
  assert.equal(a.ready, false); assert.ok(Math.abs(a.pct - 50) <= 1); assert.equal(a.shiny, false);
  assert.equal(b.ready, true); assert.equal(b.shiny, true);
  assert.deepEqual({ ...v.nextEgg }, { k: 5, parent: 6, parentShiny: true, species: 4, shiny: false });
  assert.deepEqual({ ...v.nextShiny }, { k: 8, parent: 6, parentShiny: true, species: 4, toGo: 4 });
  assert.deepEqual(Array.from(v.upcoming, (e) => e.k), Array.from({ length: 20 }, (_, i) => 5 + i));
  assert.deepEqual(Array.from(v.upcoming.filter((e) => e.shiny), (e) => e.k), [8]);
});
test('eggs: a linked account guesses until the server disagrees, then turns predictions off', () => {
  const now = Date.now();
  const g = eggGame([{ id: 132 }, { id: 6, shiny: true }], { linked: true, patch: (s) => {
    s.pension.eggs = [{ id: 4, k: 3, sp: 2, laidAt: now, hatchAt: now + 60e3 }];
  } });
  g.ns.Game.fixedRoll = (key, n, slot = 0) => (slot ? 0 : 0.01);
  let v = g.run('eggView()');
  assert.equal(v.linked, true); assert.equal(v.predOff, false);
  assert.equal(v.incubator[0].shiny, null); assert.equal(v.incubator[0].guess, true);
  assert.equal(v.nextEgg.shiny, true); assert.equal(v.nextShiny.k, 6);
  g.state.mons.push({ uid: 'm1', id: 4, ek: 2, esp: 2, ebx: 0, es: 0, shiny: false });   // formula said shiny, server said no
  v = g.run('eggView()');
  assert.equal(v.predOff, true); assert.equal(v.nextShiny, null);
  assert.equal(v.incubator[0].guess, null); assert.equal(v.nextEgg.shiny, null);
  assert.ok(v.upcoming.every((e) => e.shiny === null));
  const row = JSON.parse(g.values.get('eggq-check')).by[g.run('eggRead().me')].m1;
  assert.deepEqual({ ...row, at: 0 }, { k: 2, id: 4, g: 0, p: 1, s: 0, at: 0 });
});
test('eggs: Egg Stargazing check records carry over; one cap, other trainers go first, malformed rows dropped', () => {
  const by = { 'other:1': {}, '1:2': { bad: { k: '<img>', id: 25, at: 1 } } };
  for (let i = 0; i < 4990; i++) by['other:1']['o' + i] = { k: i, id: 25, g: 0, p: 0, s: 0, at: i };
  for (let i = 0; i < 20; i++) by['1:2']['m' + i] = { k: i, id: 25, g: 0, p: i < 5 ? 1 : 0, s: 0, at: 10000 + i };
  const g = eggGame([{ id: 6 }], { linked: true, patch: (s) => { s.mons = [{ id: 6, uid: 'new', ek: 9, es: 1, esp: 0 }]; },
    stored: { 'eggq-check': JSON.stringify({ v: 1, by }) } });
  const v = g.run('eggView()');
  assert.equal(v.predOff, true); assert.equal(g.run('eggCheckSamples(eggRead())'), 5);
  const log = JSON.parse(g.values.get('eggq-check'));
  assert.equal(log.v, 1);
  assert.equal(Object.keys(log.by['other:1']).length, 4979);
  assert.equal(Object.keys(log.by['1:2']).length, 21);
  assert.equal(log.by['1:2'].bad, undefined);
  assert.equal(log.by['other:1'].o0, undefined); assert.ok(log.by['other:1'].o11);
  assert.deepEqual(Object.keys(log.by['1:2'].new), ['k', 'id', 'g', 'p', 's', 'at']);
});
test("build check: any of the game's own bundles passes under the verified BUILD; another build, origin, path, query or hash does not", () => {
  const check = source.slice(source.indexOf('  const BUILD ='), source.indexOf('  const warn ='));
  const window = { BUILD: 'ad27572ea1' };
  const verified = vm.runInNewContext(`(() => {\n${check}\nreturn verified; })()`, { window, location: { origin: 'https://pokecatch-online.app' }, URL });
  const ok = (href, script = true) => verified(new URL(href), script);
  const base = 'https://pokecatch-online.app/bundle/app.';
  for (const h of ['55e31666b6', '79501d32e8', 'fa3dcbd8be', 'f203bbb4dc']) assert.equal(ok(`${base}${h}.js`), true);
  assert.equal(ok(`${base}55e31666b6.js?r=ad27572ea1`), true);
  assert.equal(ok(`${base}55e31666b6.js?r=ad27572ea1`, false), false);
  assert.equal(ok(`${base}55e31666b6.js?r=eb828bb48d`), false);
  for (const href of [`${base}f203bbb4dc.js?r=x`, `${base}f203bbb4dc.js#x`, `${base}F203BBB4DC.js`, `${base}f203bbb4d.js`,
    'https://pokecatch-online.app/bundle/app.js', 'https://example.com/bundle/app.f203bbb4dc.js', 'https://pokecatch-online.app/assets/app.f203bbb4dc.js']) {
    assert.equal(ok(href), false, href);
  }
  window.BUILD = 'ffffffffff'; assert.equal(ok(`${base}f203bbb4dc.js`), false);
});
// The Underground on a fake game, the game's simulate and fixedRoll faked; every wall roll that is not money finds a
// geode of the given tier. Each simulation yields a turn to the page in between.
function ugGame({ simulate, roll = () => 0, geode = 0, mons = [], ug = {}, under = {}, dex = {}, stored = {}, holdsOne = () => false }) {
  const g = game({ stored, more: () => ({ Underground: { dayKey: () => 'd1', themeOf: (key) => ({ key }), arceusOut: () => false, progress: () => null, simulate } }) });
  Object.assign(g.ns.Game, { fixedRoll: roll, statsOf: (mon) => ({ hp: mon.power }), can: () => null, holdsOne, DEX: dex, getMon: (uid) => g.state.mons.find((m) => m.uid === uid) || null });
  Object.assign(g.ns.CONFIG, { UNDERGROUND: {
    OPEN_BADGE: 'Forêt', PER_DAY: 2, PER_BOUGHT: [1, 1, 2], SLOTS: 1, SLOT_BUY: [150, 500, 1000], STEP_MS: 2800, GUARD_EVERY: 0,
    START_FLOORS: [], START_BONUS: {}, MILESTONES: [], GEODE_UP: [], GEM_PRICE: [100, 170, 340, 1000], THEMES: [{ key: 'volcanic', name: 'Volcaniques', types: [] }],
    LOOT: { BANDS: [1], FIGHT: [100], MONEY: [100], SHARDS: [1], GUARD_SHARDS: [1], GUARD_MULT: 3, WALL_ROLLS: 1, GUARD_ROLLS: 0, PLATE_THEME: 4,
      ITEMS: [{ id: 'money', kind: 'money', w: [1] }, { id: `geode${geode}`, kind: 'geode', tier: geode, w: [1] }], PLATES: {}, FOSSILS: {}, GEODES: [] },
    ...ug,
  } });
  g.state.under = { day: 'd1', sent: 0, used: {}, slots: [], next: {}, n: 0, best: 25, ...under };
  g.state.mons.push(...mons);
  return g;
}
// Works every tunnel's teams out, as the button does
async function ugTeamsOf(g) {
  let out = null;
  g.run('ugFindTeams(ugState(), { done: 0, total: 0, stop: false }).then((r) => (ugBest = r))').then((r) => { out = r; });
  for (let i = 0; i < 5000 && !out; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(out, 'the teams were worked out');
  return out;
}
// A team gets as deep as what each of its Pokémon gets alone in that tunnel, added up
const ugDepths = (deep) => async (team, theme) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid][theme.key], 0) });
const ugMon = (uid, power) => ({ uid, id: 1, power });
const ugUids = (team) => Array.from(team.mons, (m) => m.uid).sort();
const UG_TWO = [{ key: 'volcanic', name: 'Volcaniques', types: [] }, { key: 'flooded', name: 'Inondées', types: [] }];
test('underground teams: each tunnel gets the three going deepest in the simulation, not the strongest on paper, and a second team of the deepest of the rest', async () => {
  // The highest stats are "paper"'s, but it gets nowhere; the a's dig Volcanic, the c's Flooded, the b's some of both
  const deep = { paper: { volcanic: 0, flooded: 0 } };
  for (const i of [1, 2, 3]) Object.assign(deep, { [`a${i}`]: { volcanic: 30, flooded: 5 }, [`b${i}`]: { volcanic: 10, flooded: 10 }, [`c${i}`]: { volcanic: 3, flooded: 20 } });
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, mons: [ugMon('paper', 999), ...[1, 2, 3].flatMap((i) => [ugMon(`a${i}`, 300), ugMon(`b${i}`, 200), ugMon(`c${i}`, 100)])] });
  const out = await ugTeamsOf(g);
  assert.deepEqual(Array.from(out.rows, (r) => [r.th, Array.from(r.teams, (t) => [ugUids(t), t.floors, t.start])]), [
    ['volcanic', [[['a1', 'a2', 'a3'], 90, 1], [['b1', 'b2', 'b3'], 30, 1]]],
    ['flooded', [[['c1', 'c2', 'c3'], 60, 1], [['b1', 'b2', 'b3'], 30, 1]]],
  ]);
});
test("underground teams: no three the game's team picker keeps from going together, two plain ones of a kind or Zekrom with Black Kyurem", async () => {
  // Black Kyurem (64601) and Zekrom (644) go deepest, then two plain Dragonite (149) and a shiny one. As the game's
  // holdsOne has it, Zekrom never goes with Black Kyurem, and a team holds one plain Dragonite and a shiny one besides.
  const apart = [[643, [646, 64602]], [644, [646, 64601]]], being = (m) => `${m.shiny ? 'shiny' : 'mon'}:${m.id}`;
  const mons = [['bk', 64601, 50], ['zk', 644, 40], ['d1', 149, 30], ['d2', 149, 30], ['sh', 149, 25, true], ['w', 1, 5]].map(([uid, id, floors, shiny], i) => ({ uid, id, power: 600 - i * 10, shiny: !!shiny, floors }));
  const byUid = new Map(mons.map((m) => [m.uid, m]));
  const holdsOne = (uids, m) => Array.from(uids, (u) => byUid.get(u)).some((o) => being(o) === being(m) || apart.some(([a, list]) => (o.id === a && list.includes(m.id)) || (m.id === a && list.includes(o.id))));
  const g = ugGame({ simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + m.floors, 0) }), holdsOne, mons });
  const out = await ugTeamsOf(g);
  assert.deepEqual(Array.from(out.rows[0].teams, (t) => [ugUids(t), t.floors]), [[['bk', 'd1', 'sh'], 105], [['d2', 'w', 'zk'], 75]]);
});
test('underground teams: three that go deep only together are found when alone each falls to the same guard', async () => {
  // Alone every Pokémon falls on floor 9; together a three gets 30 floors deeper for each part of the tunnel it covers.
  // The six strongest cover one part, the two weakest the others: only one of the six with both of those covers all.
  const parts = ['a', 'a', 'a', 'a', 'a', 'a', 'b', 'c'];
  const mons = parts.map((part, i) => ({ uid: `x${i + 1}`, id: 1, power: 900 - 10 * i, part }));
  const g = ugGame({ simulate: async (team) => ({ floors: team.length === 1 ? 9 : 10 + 30 * new Set(team.map((m) => m.part)).size }), mons });
  const [first] = (await ugTeamsOf(g)).rows[0].teams;
  assert.equal(first.floors, 100);
  assert.deepEqual(Array.from(first.mons, (m) => m.part).sort(), ['a', 'b', 'c']);
});
test('underground teams: a team starts deeper when only from there it reaches a legendary geode, and from floor 1 when it falls on the floor it would start on', async () => {
  // From floor 1 the strong three get 10 floors deep and any other team 3; started at floor 25 the strong three get to 32
  // while the others fall on floor 25. Only the next expedition's wall roll on floor 30 finds a geode, a legendary one.
  const g = ugGame({
    simulate: async (team, _theme, start) => ({ floors: team.every((m) => m.uid.startsWith('strong')) ? (start > 1 ? 32 : 10) : (start > 1 ? start - 1 : 3) }),
    roll: (_key, seed, i) => (seed === '0:30' && i === 2 ? 0.9 : 0), geode: 3, ug: { START_FLOORS: [25] },
    mons: [1, 2, 3].flatMap((i) => [ugMon(`strong${i}`, 900), ugMon(`weak${i}`, 300)]),
  });
  const [row] = (await ugTeamsOf(g)).rows;
  assert.deepEqual(Array.from(row.teams, (t) => [ugUids(t), t.start, t.floors]), [[['strong1', 'strong2', 'strong3'], 25, 32], [['weak1', 'weak2', 'weak3'], 1, 3]]);
});
// The order's steps as [number, bay, tunnel, team], a number no bay takes as [number, null], one the bay drawing a
// tunnel takes after the first round as [number, 'drawn', tunnel, team]
const ugSteps = (plan) => Array.from(plan.steps, (x) => (x.drawn ? [x.n, 'drawn', x.th, x.k] : x.bay == null ? [x.n, null] : [x.n, x.bay, x.th, x.k]));
test("underground order: free bays take the next numbers with their next tunnels' teams, no Pokémon sent twice, the most floors in all", async () => {
  // "star" goes deepest in both tunnels, so both first teams have it. Flooded's first brings the most; Volcanic's first
  // shares star with it and its second team (the x's) brings less than most, so Volcanic's bay sends the deepest three
  // the plan leaves there, v1, v2 and x1, which bring more than the x's.
  const deep = { star: { volcanic: 50, flooded: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 10 }, [`f${i}`]: { volcanic: 1, flooded: 20 } });
  for (const i of [1, 2, 3]) deep[`x${i}`] = { volcanic: 5, flooded: 5 };
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  const out = await ugTeamsOf(g);
  assert.deepEqual(Array.from(out.rows, (r) => Array.from(r.teams, ugUids)), [[['star', 'v1', 'v2'], ['x1', 'x2', 'x3']], [['f1', 'f2', 'star'], ['v1', 'v2', 'x1']]]);
  // No geode anywhere, so no number is worth waiting for: both bays go on the next two, the third waits for one back
  assert.deepEqual(ugSteps(out.plan), [[0, 0, 'volcanic', null], [1, 1, 'flooded', 0], [2, null]]);
  assert.deepEqual([ugUids(out.plan.steps[0]), out.plan.steps[0].floors], [['v1', 'v2', 'x1'], 45]);
});
test("underground apply: a number's three go in its bay's team as the game's team picker keeps them, out of any other bay's, and not once one has gone", async () => {
  // As in the test above: bay 1 sends Flooded's first team (f1, f2, star) on number 1, bay 0 the v's and x1 on number 0.
  // Bay 0's team holds star and x3 as you left it, bay 1's x2.
  const deep = { star: { volcanic: 50, flooded: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 10 }, [`f${i}`]: { volcanic: 1, flooded: 20 } });
  for (const i of [1, 2, 3]) deep[`x${i}`] = { volcanic: 5, flooded: 5 };
  const g = ugGame({ simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  g.state.eventTeams = { 'under:0': ['star', 'x3'], 'under:1': ['x2'] };
  g.ns.Game.eventTeam = (key) => (g.state.eventTeams[key] ||= []);
  g.document.querySelector = () => null;
  await ugTeamsOf(g);
  const teams = () => Object.fromEntries(Object.entries(g.state.eventTeams).map(([key, list]) => [key, Array.from(list).sort()]));
  assert.equal(g.run('ugApply(1)'), true);
  assert.deepEqual(teams(), { 'under:0': ['x3'], 'under:1': ['f1', 'f2', 'star'] });
  assert.deepEqual(g.calls, [['save']]);
  assert.equal(g.run('ugHolds([...ugPlanOf(ugState()).values()].find((x) => x.n === 1))'), true);
  // v1 has gone since the order was worked out: number 0's team is left as it is, to work out again
  g.state.under.used = { v1: true };
  assert.equal(g.run('ugApply(0)'), false);
  assert.deepEqual(teams(), { 'under:0': ['x3'], 'under:1': ['f1', 'f2', 'star'] });
  assert.equal(g.run('ugBest.stale'), 0);
});
test('underground order: the strong team waits for the number whose legendary geode only it reaches while the other free bay takes the next; a bay gone otherwise is kept no more', async () => {
  // Only number 2's wall roll on floor 30 finds a geode, a legendary one. The s's get 36 floors deep in Volcanic (bay
  // 1's next tunnel) and 6 in Flooded, the f's 24 in Flooded: only the s's reach it, and only from bay 1. With two bays
  // and three tunnels, the tunnels drawn after this round are left to chance, so the bay waits.
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: { volcanic: 12, flooded: 2, dark: 1 }, [`v${i}`]: { volcanic: 4, flooded: 1, dark: 1 }, [`f${i}`]: { volcanic: 1, flooded: 8, dark: 1 } });
  const g = ugGame({
    simulate: ugDepths(deep), roll: (_key, seed, i) => (seed === '2:30' && i === 2 ? 0.9 : 0), geode: 3,
    ug: { THEMES: [...UG_TWO, { key: 'dark', name: 'Sombres', types: [] }], PER_DAY: 4 }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 1, 'flooded', 0], [1, null], [2, 0, 'volcanic', 0], [3, null], [4, null]]);
  assert.deepEqual(ugUids(out.plan.steps[2]), ['s1', 's2', 's3']);
  const kept = () => JSON.parse(g.run('JSON.stringify([...ugPlanOf(ugState())].map(([bay, x]) => [bay, x.n]))'));
  // Number 0 has gone from bay 2 as planned, its next tunnel drawn: bay 1 is still kept for number 2
  const slot = (id, bay, theme) => ({ id, bay, theme, start: 0, end: 9e15, mons: [], res: { floors: 1 } });
  Object.assign(g.state.under, { n: 1, sent: 1, slots: [slot('e1', 1, 'flooded')], next: { 0: 'volcanic', 1: 'volcanic' } });
  assert.deepEqual(kept(), [[0, 2]]);
  // Bay 1 went on number 1 instead, and its next tunnel was drawn again: it is kept no more
  Object.assign(g.state.under, { n: 2, sent: 2, slots: [slot('e1', 1, 'flooded'), slot('e2', 0, 'volcanic')], next: { 0: 'flooded', 1: 'volcanic' } });
  assert.deepEqual(kept(), []);
});
test("underground order: a number's team is the three going deepest on that very number, not the best over the next ones", async () => {
  // a3 shines on numbers 1 and 2 but less on number 0, where b1 does: over the next three numbers the a's go deepest,
  // on number 0 a1, a2 and b1
  const deep = { a1: [30, 30, 30], a2: [30, 30, 30], a3: [10, 40, 40], b1: [25, 0, 0], c1: [5, 5, 5], c2: [5, 5, 5], c3: [5, 5, 5] };
  const g = ugGame({ simulate: async (team, _theme, _start, n) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid][n], 0) }),
    under: { next: { 0: 'volcanic' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)) });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugUids(out.rows[0].teams[0]), ['a1', 'a2', 'a3']);
  assert.deepEqual([ugUids(out.plan.steps[0]), out.plan.steps[0].floors], [['a1', 'a2', 'b1'], 85]);
});
test('underground order: a number whose legendary geode every team reaches keeps no bay waiting: the bays take the next numbers', async () => {
  // As above, but number 2's legendary geode lies on floor 3, which every team gets past: whoever takes number 2 later
  // finds it, so no bay waits for it
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: { volcanic: 12, flooded: 2 }, [`v${i}`]: { volcanic: 4, flooded: 1 }, [`f${i}`]: { volcanic: 1, flooded: 8 } });
  const g = ugGame({
    simulate: ugDepths(deep), roll: (_key, seed, i) => (seed === '2:3' && i === 2 ? 0.9 : 0), geode: 3,
    ug: { THEMES: UG_TWO, PER_DAY: 4 }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } }, mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 0, 'volcanic', 0], [1, 1, 'flooded', 0], [2, null], [3, null], [4, null]]);
});
test("underground order: a free bay whose tunnel's two teams both go from other bays sends the three going deepest there of the Pokémon the order leaves", async () => {
  // The s's then the v's lead every tunnel: two bays take them, so the third gets the deepest three left, the w's
  const deep = {};
  for (const i of [1, 2, 3]) Object.assign(deep, { [`s${i}`]: 10, [`v${i}`]: 5, [`w${i}`]: 3, [`z${i}`]: 1 });
  const g = ugGame({
    simulate: async (team) => ({ floors: team.reduce((sum, m) => sum + deep[m.uid], 0) }),
    ug: { THEMES: [...UG_TWO, { key: 'crystal', name: 'Cristaux', types: [] }] }, under: { extra: 2, next: { 0: 'volcanic', 1: 'flooded', 2: 'crystal' } },
    mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g);
  const sent = Array.from(out.plan.steps).filter((x) => x.bay != null).map((x) => [x.k, ugUids(x), x.floors]).sort((a, b) => b[2] - a[2]);
  assert.deepEqual(sent, [[0, ['s1', 's2', 's3'], 30], [1, ['v1', 'v2', 'v3'], 15], [null, ['w1', 'w2', 'w3'], 9]]);
});
test("underground order: a bay sends the best three the other bays leave when they beat its tunnel's second team", async () => {
  // "star" leads both tunnels. Volcanic's bay sends star, v1 and v2, so Flooded's first team (star, f1, f2) is gone and
  // its second (the x's) gets 15 floors where f1, f2 and x1 get 45.
  const deep = { star: { volcanic: 50, flooded: 50 } };
  for (const i of [1, 2]) Object.assign(deep, { [`v${i}`]: { volcanic: 20, flooded: 2 }, [`f${i}`]: { volcanic: 2, flooded: 20 } });
  for (const i of [1, 2, 3, 4]) deep[`x${i}`] = { volcanic: 5, flooded: 5 };
  const power = { star: 900, v: 500, f: 500, x: 100 };
  const g = ugGame({
    simulate: ugDepths(deep), ug: { THEMES: UG_TWO }, under: { extra: 1, next: { 0: 'volcanic', 1: 'flooded' } },
    mons: Object.keys(deep).map((uid) => ugMon(uid, power[uid.replace(/\d/, '')])),
  });
  const out = await ugTeamsOf(g);
  assert.deepEqual(ugSteps(out.plan), [[0, 0, 'volcanic', 0], [1, 1, 'flooded', null], [2, null]]);
  assert.deepEqual([ugUids(out.plan.steps[1]), out.plan.steps[1].floors], [['f1', 'f2', 'x1'], 45]);
});
test('underground order: once every bay has gone, the tunnels drawn next are sure, and a team is kept for one no bay has drawn when only there it reaches a legendary geode', async () => {
  // Three bays and six tunnels: once the bays go to Flooded, Ancient and Crystal, their next tunnels are sure to be the
  // other three, one each. Only number 3's wall roll on floor 40 finds a geode, a legendary one, and only the s's in
  // Tunnels get that deep (45; 36 in the bays' tunnels, where they are the first team). Kept for Tunnels on number 3,
  // they leave the first round to the a's, b's and c's.
  const six = ['flooded', 'volcanic', 'crystal', 'dark', 'ancient', 'tunnels'];
  const deep = {}, at = (here) => Object.fromEntries(six.map((k) => [k, here[k] ?? 1]));
  for (const i of [1, 2, 3]) {
    Object.assign(deep, {
      [`s${i}`]: at({ flooded: 12, ancient: 12, crystal: 12, tunnels: 15 }),
      [`a${i}`]: at({ flooded: 10 }), [`b${i}`]: at({ ancient: 10 }), [`c${i}`]: at({ crystal: 10 }),
    });
  }
  const g = ugGame({
    simulate: ugDepths(deep), roll: (_key, seed, i) => (seed === '3:40' && i === 2 ? 0.9 : 0), geode: 3,
    ug: { THEMES: six.map((key) => ({ key, name: key, types: [] })), PER_DAY: 4 }, under: { extra: 2, next: { 0: 'flooded', 1: 'ancient', 2: 'crystal' } },
    mons: Object.keys(deep).map((uid, i) => ugMon(uid, 100 - i)),
  });
  const out = await ugTeamsOf(g), steps = ugSteps(out.plan);
  assert.deepEqual(Array.from(out.plan.drawn).sort(), ['dark', 'tunnels', 'volcanic']);
  assert.deepEqual(steps.slice(0, 3).map((x) => x.slice(1)).sort(), [[0, 'flooded', 1], [1, 'ancient', 1], [2, 'crystal', 1]]);
  assert.deepEqual(steps.slice(3), [[3, 'drawn', 'tunnels', 0], [4, null], [5, null]]);
  assert.deepEqual([ugUids(out.plan.steps[3]), out.plan.steps[3].floors], [['s1', 's2', 's3'], 45]);
});
test('mining record: each expedition counts once; a team keeps its deepest run whatever order its Pokémon went in; a malformed record starts over', () => {
  const g = ugGame({ simulate: async () => ({ floors: 0 }), stored: { 'cc-ugLog': '{"teams":5}' } });
  const ids = { a: 289, b: 445, c: 149, d: 25 };
  const slot = (id, order, floors, more = {}) => ({ id, bay: 0, theme: 'volcanic', from: 150, start: 1000, mons: order.map((uid) => ({ uid, id: ids[uid], level: 100, shiny: uid === 'b' })), res: { floors }, ...more });
  const log = () => JSON.parse(g.values.get('cc-ugLog'));
  g.state.under.slots = [slot('e1', ['a', 'b', 'c'], 190)];
  g.run('ugRecord()'); g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.k, e.best, e.runs, e.from, e.th]), [['a|b|c', 190, 1, 150, 'volcanic']]);
  assert.deepEqual(log().teams[0].mons, [{ id: 289, s: false }, { id: 445, s: true }, { id: 149, s: false }]);
  // The same three in another order, not as deep: one more run, the deepest kept
  g.state.under.slots.push(slot('e2', ['c', 'a', 'b'], 150, { from: 1 }));
  g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.best, e.runs, e.from]), [[190, 2, 150]]);
  // Deeper from floor 1, and another team
  g.state.under.slots = [slot('e3', ['b', 'c', 'a'], 200, { from: 1 }), slot('e4', ['a', 'b', 'd'], 120)];
  g.run('ugRecord()');
  assert.deepEqual(log().teams.map((e) => [e.k, e.best, e.runs, e.from]), [['a|b|c', 200, 3, 1], ['a|b|d', 120, 1, 150]]);
  assert.deepEqual(log().seen, ['e1', 'e2', 'e3', 'e4']);
});

// Battles on a fake game: its team rules as the game has them (one of each Pokémon, Reshiram and Zekrom kept apart from
// Kyurem, one legendary in Elite), and an engine where a run is won when the team's power reaches what that run's seed
// asks (or, with rule, when rule(team, seed) says so). The legend's battle starts at the first step, the share of its
// health the team's power falls short of left in it, and is settled at the next. As in the game, the legend's step is
// left either way: with the victory, or with the legend fleeing once the team is down; and a zone shut on the game's
// clock (shut(time)) sends the team out at the first step.
function battleGame({ mons, need, rule = null, zoneTeam = null, elite = false, shut = () => false }) {
  const zone = { id: 145, region: 'unova', level: 100, zone: 'Zone', dex: [1, 649] };
  let clock = null;
  const now = () => clock ?? Date.now();
  const g = game({ more: () => ({ LegendZones: {
    ZONES: [zone], ROAM_ZONES: [], get: () => zone, state: () => (elite ? 'done' : 'open'), foe: (z) => z.id, eliteFoe: (z) => z.id,
    eliteBest: () => 0, eliteShown: () => elite, eliteOpen: () => true, whenText: () => '', leagueOpen: () => false, leagueBest: () => 0,
    shut: () => shut(now()),
  } }) });
  g.clock = () => clock;
  const G = g.ns.Game, being = (m) => m && `mon:${m.id}`, species = (m) => m && `sp:${m.id}`;
  const apart = (a, b) => !!a && !!b && [[643, [646]], [644, [646]]].some(([x, ys]) => (a.id === x && ys.includes(b.id)) || (b.id === x && ys.includes(a.id)));
  const getMon = (u) => G.S.mons.find((m) => m.uid === u), isLegend = (id) => [150, 249, 250, 643, 644, 646].includes(id);
  const oneSpecies = (list) => {
    const keys = new Set(), kept = [];
    return list.filter((u) => { const m = getMon(u), k = species(m); if (!k || keys.has(k) || kept.some((x) => apart(m, x))) return false; keys.add(k); kept.push(m); return true; });
  };
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, now, setClock: (t) => { clock = t; },
    enterRegion: () => false, healTeam: () => {}, activeTeam: () => G.S.team, maxHp: () => 100, can: () => null,
    getMon, allMons: () => [...G.S.mons], underMons: () => (G.S.under?.slots || []).flatMap((s) => s.mons || []), isLegend, speciesOf: species, beingOf: being, oneSpecies,
    eliteTeam: (list) => { let n = 0; return oneSpecies(list).filter((u) => !isLegend(getMon(u)?.id) || n++ < 1); },
    holdsOne: (list, m) => list.some((u) => being(getMon(u)) === being(m) || apart(m, getMon(u))),
    eventTeam: (key) => (G.S.eventTeams[key] ||= []),
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: m.power, dot: 0, para: 0 }),
    counterTeam: (entries, size) => [...entries].sort((a, b) => b.value - a.value).slice(0, size).map((e) => e.uid),
    step: () => {
      const S = G.S, power = S.team.reduce((sum, u) => sum + (getMon(u)?.power || 0), 0);
      if (shut(now())) { S.adv.nodes = []; return [{ type: 'zoneShut' }]; }
      if (!S.adv.battle) { S.adv.battle = { enemies: [{ hp: Math.max(0, Math.round(100 - (100 * power) / need(dice.seed))) }] }; return [{ type: 'battleStart' }]; }
      S.adv.node++;
      return (rule ? rule(S.team, dice.seed) : power >= need(dice.seed)) ? [{ type: 'victory' }] : [{ type: 'allyKo' }, { type: 'fled' }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, MAX_LEVEL: 100, ELITE: { TIERS: [1, 2, 3, 4, 5], LEGENDS: 1 }, LEGEND_ZONE: { WILD: 4, WILD_LV: [12, 6] } });
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = zoneTeam ? { 'zone:145': zoneTeam } : {};
  return g;
}
// Works a listed fight out (the first, or the first of a kind), yielding to the page in between as on the page, and
// keeps the result for Apply
async function battleOf(g, kind = null) {
  let res = null;
  g.run(`(() => { const f = btFights().find((x) => ${kind ? `x.kind === '${kind}'` : 'true'}); return btSearchOf(f)(f, { runs: 0, stop: false }).then((r) => { btRes[f.key] = r; return r; }); })()`).then((r) => { res = r; });
  for (let i = 0; i < 2000 && !res; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    for (const [id, t] of [...g.timers]) { g.timers.delete(id); t.fn(); }
  }
  assert.ok(res, 'the fight was worked out');
  return res;
}
const fillers = () => [1, 2, 3, 4, 5, 6].map((id) => ({ uid: `f${id}`, id, power: 10 }));
test('battles: the best team keeps to the game\'s team rules: Reshiram or Zekrom never with Kyurem, one legendary at most in Elite', async () => {
  // Every run asks 140 power: Kyurem with five others gets there, and Zekrom and Reshiram with it would get there easier
  const zone = await battleOf(battleGame({ need: () => 140, mons: [{ uid: 'kyurem', id: 646, power: 100 }, { uid: 'zekrom', id: 644, power: 95 }, { uid: 'reshiram', id: 643, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(zone.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(zone.best.wins, 60);
  // In Elite one legendary: Mewtwo with five others, not Lugia and Ho-Oh as well
  const elite = await battleOf(battleGame({ elite: true, need: () => 140, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, { uid: 'hooh', id: 250, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(elite.best.uids), ['mewtwo', 'f1', 'f2', 'f3', 'f4', 'f5']);
  // The zone's team as the game holds it, three legendaries in it: the game sends Mewtwo and the others only, which the
  // chance is worked out for, and the team in place keeps the whole team to show who stays out
  const held = ['mewtwo', 'lugia', 'f1', 'hooh', 'f2', 'f3'];
  const cut = await battleOf(battleGame({ elite: true, need: () => 140, zoneTeam: held, mons: [{ uid: 'mewtwo', id: 150, power: 100 }, { uid: 'lugia', id: 249, power: 95 }, { uid: 'hooh', id: 250, power: 90 }, ...fillers()] }));
  assert.deepEqual(Array.from(cut.now.uids), ['mewtwo', 'f1', 'f2', 'f3']);
  assert.deepEqual(Array.from(cut.now.held), held);
});
test('battles: the chances count the runs won past the fight\'s last step, the current team being the zone\'s own; Apply puts the best team in the zone\'s team and saves', async () => {
  // The zone's team (150 power) loses every run whose seed is a multiple of 4, which asks 200; the box's six strongest
  // (300) win them all
  const weak = [11, 12, 13, 14, 15, 16].map((id) => ({ uid: `w${id}`, id, power: 25 }));
  const strong = [21, 22, 23, 24, 25, 26].map((id) => ({ uid: `s${id}`, id, power: 50 }));
  const g = battleGame({ need: (seed) => (seed % 4 === 0 ? 200 : 100), mons: [...weak, ...strong], zoneTeam: weak.map((m) => m.uid) });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.now.n, res.best.wins, res.best.n], [45, 60, 60, 60]);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), strong.map((m) => m.uid));
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('battles: when no team wins, the team from the box coming closest is still offered, full, and Apply puts it in', async () => {
  // Every run asks 1000 power, more than any team has: the zone's team, Kyurem alone (100), takes a tenth of the
  // legend's health, and Kyurem with five others (150) more
  const g = battleGame({ need: () => 1000, zoneTeam: ['kyurem'], mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()] });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.best.wins], [0, 0]);
  assert.deepEqual(Array.from(res.now.uids), ['kyurem']);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
});
test('battles: a team in place short of a full one stays the best as it is when filled up it wins fewer of the same runs', async () => {
  // Five in place reach the 140 every run asks; the one Pokémon left in the box drags any team it joins below it
  const five = [1, 2, 3, 4, 5].map((id) => ({ uid: `a${id}`, id, power: 30 }));
  const g = battleGame({ need: () => 140, zoneTeam: five.map((m) => m.uid), mons: [...five, { uid: 'drag', id: 6, power: -40 }] });
  const res = await battleOf(g);
  assert.deepEqual([res.now.wins, res.best.wins], [60, 60]);
  assert.deepEqual(Array.from(res.best.uids), five.map((m) => m.uid));
});
test('battles: a swap winning the first runs by luck is not offered: the best swaps of a round must do better on more runs', async () => {
  // Kyurem in for f1 wins the first 8 runs, which teams are first weighed on, and none after; Reshiram in for any of
  // the six wins three runs in four
  const rule = (team, seed) => (team.includes('kyurem') && !team.includes('f1') ? seed < 8 : team.includes('reshiram') && seed % 4 !== 3);
  const res = await battleOf(battleGame({ need: () => 1000, rule, mons: [...fillers(), { uid: 'kyurem', id: 646, power: 5 }, { uid: 'reshiram', id: 643, power: 5 }] }));
  assert.equal(res.best.wins, 45);
  assert.ok(res.best.uids.includes('reshiram'));
});
test('battles: Pokémon out on an expedition count as the box\'s, under the game\'s rules; Apply waits until they are collected', async () => {
  // Every run asks 140 power. The Kyurem out on an expedition with five others gets there; the weaker one in the box does
  // not, and both Kyurems together, which the rules forbid, would
  const g = battleGame({ need: () => 140, mons: [{ uid: 'kyurem2', id: 646, power: 60 }, ...fillers()] });
  g.state.under = { slots: [{ mons: [{ uid: 'kyurem', id: 646, power: 100 }], end: Date.now() + 3600000 }] };
  const res = await battleOf(g);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(res.best.wins, 60);
  // Out, the game would drop it from the team: nothing is written, and the team is not called unfit
  assert.equal(g.run('btApply("zone:145")'), false);
  assert.equal(g.state.eventTeams['zone:145'], undefined);
  assert.ok(!g.run('btRes["zone:145"].stale'));
  // Collected, it is back in the box
  g.state.mons.push(...g.state.under.slots[0].mons);
  g.state.under.slots = [];
  assert.equal(g.run('btApply("zone:145")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['zone:145']), ['kyurem', 'f1', 'f2', 'f3', 'f4', 'f5']);
});
test('battles: of two teams doing as well, the one without Pokémon out on an expedition, so it can go in now', async () => {
  // Every run asks 140 power: the Kyurem out on an expedition (150 with five others) and the one in the box (145) both
  // get there
  const g = battleGame({ need: () => 140, mons: [{ uid: 'kyurem2', id: 646, power: 95 }, ...fillers()] });
  g.state.under = { slots: [{ mons: [{ uid: 'kyurem', id: 646, power: 100 }], end: Date.now() + 3600000 }] };
  const res = await battleOf(g);
  assert.deepEqual(Array.from(res.best.uids), ['kyurem2', 'f1', 'f2', 'f3', 'f4', 'f5']);
  assert.equal(g.run('btApply("zone:145")'), true);
});
test('battles: a zone shut now by its time window is played as when it next opens, the game\'s clock put back after; one that does not open says so', async () => {
  // The zone opens in five hours; until then the game sends the team out at the first step, which no team gets past
  const opens = Date.now() + 5 * 3600e3;
  const g = battleGame({ need: () => 140, shut: (t) => t < opens, mons: [{ uid: 'kyurem', id: 646, power: 100 }, ...fillers()] });
  const res = await battleOf(g);
  assert.equal(res.best.wins, 60);
  assert.ok(res.when >= opens && res.when < opens + 3600e3, 'played in the first hour it is open');
  assert.equal(g.clock(), null);
  // Shut for good (a phase the game holds): nothing is played, and the result says so
  const never = await battleOf(battleGame({ need: () => 140, shut: () => true, mons: fillers() }));
  assert.equal(never.shut, true);
});

// The daily modes on a fake game. The Pokéblock boss's attack comes from a stand-in for the game's plan, worked out from
// the team in order and the day: later places strike more often, and each of its four steps is a bar of 100. A Candy
// Factory run, started as the game's newRun starts one (once a day, with the mode's own team), reaches a floor set by
// the team's power and the run's seed. Pokémon with id 999 come from across a link, which neither mode lets in.
function dailyGame({ mons, teams = {}, played = false }) {
  const day = { day: '2026-03-01', boss: 143, taste: 'atk', type: 'fire' }, days = [];
  const STEPS = [{ lv: 50 }, { lv: 70 }, { lv: 85 }, { lv: 100 }];
  const plan = (team, d) => {
    days.push(d?.day);
    const dmg = d ? team.reduce((s, m, i) => s + m.power * (i + 1), 0) : 0, step = Math.min(STEPS.length - 1, Math.floor(dmg / 100));
    return { step, pct: Math.max(0, 1 - (dmg - 100 * step) / 100), dmg, items: { 'taste-spicy': step } };
  };
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    BlocBoss: { TEAM_KEY: 'bloc', unlocked: () => true, today: () => day, allowed: (m) => m.id !== 999, stepsOf: () => STEPS, plan },
    CandyRun: { TEAM_KEY: 'candy', unlocked: () => true, today: () => day, allowed: (m) => m.id !== 999, poolOf: () => [{ id: 4 }] },
  }) });
  const G = g.ns.Game, getMon = (u) => G.S.mons.find((m) => m.uid === u);
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; },
    getMon, allMons: () => [...G.S.mons], underMons: () => [], isLegend: () => false, beingOf: (m) => m && `mon:${m.id}`, speciesOf: (m) => m && `sp:${m.id}`,
    eventTeam: (key) => (G.S.eventTeams[key] ||= []),
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: m.power, dot: 0, para: 0 }),
    startTower: (_ignore, kind, from) => {
      const S = G.S;
      if (kind !== 'candy' || S.candy?.run || S.candy?.played === day.day) return false;
      S.candy = { ...S.candy, played: day.day, run: { floor: from, team: [...S.eventTeams.candy] } };
      S.adv.tower = { kind };
      return true;
    },
    step: () => {
      const S = G.S, power = S.candy.run.team.reduce((s, u) => s + (getMon(u)?.power || 0), 0);
      S.adv.tower = null;
      S.candy.run = null;
      return [{ type: 'towerEnd', floor: Math.floor(power / 10) + (dice.seed % 3) }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, BLOC_BOSS: { TEAM: 10 }, CANDY_RUN: { TEAM: 6 } });
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = teams;
  g.state.candy = { played: played ? day.day : null, run: null, best: 0 };
  return { ...g, days };
}
test('battles: the Pokéblock boss is worked out exactly from today\'s boss, the best team found with its order, which Apply keeps', async () => {
  // Ten that may go, the strongest striking last does most; the strongest of all comes from across a link
  const mons = [...Array.from({ length: 10 }, (_, i) => ({ uid: `b${i + 1}`, id: 101 + i, power: i + 1 })), { uid: 'x', id: 999, power: 50 }];
  const g = dailyGame({ mons, teams: { bloc: ['b1', 'b2', 'b3', 'b4', 'b5'] } });
  const res = await battleOf(g, 'bloc');
  assert.deepEqual(Array.from(res.best.uids), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10']);
  assert.deepEqual([res.best.step, Math.round(100 * res.best.pct), res.now.step, Math.round(100 * res.now.pct)], [3, 15, 0, 45]);
  assert.ok(g.days.length && g.days.every((d) => d === '2026-03-01'));
  assert.equal(g.run('btApply("bloc:2026-03-01")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.bloc), Array.from(res.best.uids));
});
test('battles: Candy Factory runs start fresh from floor 1 even after today\'s, teams ranked by the floor reached; Apply waits while a run is under way', async () => {
  // Eight that may go, 10 to 80 power, and a far stronger one from across a link; a run gets a floor per 10 power, and
  // 0 to 2 more by its seed
  const mons = [...Array.from({ length: 8 }, (_, i) => ({ uid: `c${i + 1}`, id: 201 + i, power: 10 * (i + 1) })), { uid: 'x', id: 999, power: 500 }];
  const g = dailyGame({ mons, teams: { candy: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'] }, played: true });
  const res = await battleOf(g, 'candy');
  assert.deepEqual(Array.from(res.best.uids).sort(), ['c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
  assert.deepEqual([res.now.floor, res.now.top, res.best.floor, res.best.top, res.best.n], [22, 23, 34, 35, 12]);
  assert.deepEqual([g.state.candy.played, g.state.candy.run], ['2026-03-01', null]);
  g.state.candy.run = { floor: 5 };
  assert.equal(g.run('btApply("candy:2026-03-01")'), false);
  assert.deepEqual(Array.from(g.state.eventTeams.candy), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  g.state.candy.run = null;
  assert.equal(g.run('btApply("candy:2026-03-01")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.candy), Array.from(res.best.uids));
});
test('battles: a Candy Factory team in place short of a full one is offered full, even when the one more adds no floor', async () => {
  // Five strong ones in place and a weak one whose power adds no floor to theirs: the five alone get as far
  const mons = [...Array.from({ length: 5 }, (_, i) => ({ uid: `a${i + 1}`, id: 301 + i, power: 100 })), { uid: 'w', id: 310, power: 5 }];
  const g = dailyGame({ mons, teams: { candy: ['a1', 'a2', 'a3', 'a4', 'a5'] } });
  const res = await battleOf(g, 'candy');
  assert.deepEqual(Array.from(res.now.uids), ['a1', 'a2', 'a3', 'a4', 'a5']);
  assert.deepEqual(Array.from(res.best.uids), ['a1', 'a2', 'a3', 'a4', 'a5', 'w']);
});

// The Battle Tower on a fake game, kept as the game's Tower module keeps it: this week's run in the save, and a cache of
// the run's Pokémon, read from the run the first time and emptied only by finish. A run starts as the game's starts it:
// the one under way, else a fresh one from floor 1 with the whole box. On every second floor the first Pokémon
// standing goes down; with none left the run ends, 0 to 2 floors further by its seed. Clearing a tenth floor above the
// week's record posts it to the news feed, as the game does.
function towerGame({ mons, run = null, hold = false }) {
  const week = '2026-11-30', posts = [];
  let cache = null;
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    News: { share: (x) => posts.push(x) },
    Tower: {
      weekKey: () => week,
      finish: () => { const S = g.ns.Game.S; S.tower ||= { best: null, run: null }; S.tower.run = null; cache = null; },
      left: () => [...own().values()].filter((m) => m.hp > 0).length,
    },
  }) });
  const G = g.ns.Game, own = () => (cache ||= new Map((G.S.tower?.run?.mons || []).map((m) => [m.uid, m])));
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, regionDone: (k) => k === 'hoenn',
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv,
    startTower: (_ignore, kind) => {
      const S = G.S;
      if (kind !== 'tower' || hold) return false;
      S.tower.run ||= { week, floor: 1, mons: S.mons.map((m) => ({ uid: `t:${m.uid}`, id: m.id, hp: 1 })) };
      S.adv.tower = { kind };
      return true;
    },
    step: () => {
      const S = G.S, run = S.tower.run, up = [...own().values()].filter((m) => m.hp > 0);
      if (!up.length) {
        const floor = run.floor - 1 + (dice.seed % 3);
        S.adv.tower = null;
        g.ns.Tower.finish();
        return [{ type: 'towerEnd', kind: 'tower', floor }];
      }
      if (run.floor % 2 === 0) up[0].hp = 0;
      const record = S.tower.best?.week === week ? S.tower.best.floor : 0;
      if (run.floor % 10 === 0 && run.floor > record) g.ns.News.share({ k: 'tower', n: run.floor });
      if (run.floor > record) S.tower.best = { week, floor: run.floor, ms: 0 };
      run.floor++;
      return [{ type: 'towerFloor', kind: 'tower', floor: run.floor - 1 }];
    },
  });
  g.state.mons.push(...mons);
  g.state.tower = { best: null, run };
  return { ...g, posts };
}
const towerMons = (n) => Array.from({ length: n }, (_, i) => ({ uid: `m${i + 1}`, id: 301 + i }));
test('battles: the Battle Tower is played fresh from floor 1 and on from the run under way; the save, its run and the news feed stay as they were', async () => {
  // Six in the box: a fresh run is down to none on floor 12 and ends 0 to 2 floors on. The run under way stands on
  // floor 5 with one left, which the game has read into its cache
  const mons = towerMons(6);
  const g = towerGame({ mons, run: { week: '2026-11-30', floor: 5, mons: mons.map((m, i) => ({ uid: `t:${m.uid}`, id: m.id, hp: i ? 0 : 1 })) } });
  assert.equal(g.ns.Tower.left(), 1);
  const before = JSON.stringify(g.state.tower);
  const res = await battleOf(g, 'tower');
  assert.deepEqual([res.fresh.floor, res.fresh.lo, res.fresh.hi, res.fresh.from, res.fresh.left], [13, 12, 14, 1, 6]);
  assert.deepEqual([res.cont.floor, res.cont.lo, res.cont.hi, res.cont.from, res.cont.left], [7, 6, 8, 5, 1]);
  assert.equal(JSON.stringify(g.state.tower), before);
  assert.equal(g.ns.Tower.left(), 1);
  assert.deepEqual(g.posts, []);
});
test('battles: a Battle Tower run of an earlier week is not under way; a Tower the game will not start says so', async () => {
  const old = await battleOf(towerGame({ mons: towerMons(2), run: { week: '2026-11-23', floor: 9, mons: [] } }), 'tower');
  assert.deepEqual([old.fresh.from, old.fresh.left, old.cont], [1, 2, null]);
  const held = await battleOf(towerGame({ mons: towerMons(2), hold: true }), 'tower');
  assert.equal(held.closed, true);
});

// Today's raid on a fake game, kept as the game's Raids module keeps it: its record in the save, which its getters set
// up (they count each read there) and in which they draw a region's trainers at random when it has none; your friends'
// pairs from the friends list the game has loaded, the accepted ones only. A raid starts as the game's starts it: your
// two from the raid's team, the allies picked made into allies, the event written. From the next step the team (your
// two and the allies' pairs) deals its power to the boss each turn; the boss falls when its health (400 to 600 by the
// run's seed) runs out, and the team after 4 turns. At the fall the game throws its ball: any catch rate left catches
// the boss and posts it to the news feed; then it records the throw, which has its Raids page redrawn.
function raidGame({ mons, held, friends = [], raids }) {
  const date = '2026-12-06', posts = [], emits = [];
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    News: { share: (x) => posts.push(x) },
    Cloud: { friends: { list: friends } },
    Raids: {
      dateKey: () => date, ready: () => true, regions: () => (rec(), [{ key: 'kanto' }]), bossOn: () => 6, teamKey: (r) => `raid:${r}`,
      done: (r) => !!rec().done[r], tried: () => 0, pity: () => 0, emit: () => emits.push(g.ns.Game.S === g.state),
      offers: (r) => [...g.ns.Cloud.friends.list.filter((f) => f.status === 'accepted').map((f) => ({ key: `f-${f.uid}`, name: f.name, friend: true, mons: f.raidBy })), ...bots(r)],
    },
  }) });
  const G = g.ns.Game, getMon = (u) => G.S.mons.find((m) => m.uid === u);
  const rec = () => { const R = (G.S.raids ||= { done: {}, pick: {}, bots: {}, botsV: 3, allies: [] }); R.reads = (R.reads || 0) + 1; return R; };
  const bots = (r) => {
    const R = rec();
    if ((R.bots[r]?.length || 0) < 6) { R.bots[r] = Array.from({ length: 6 }, (_, i) => ({ key: `bot-new${i}`, name: `New ${i}`, mons: [{ uid: `bot-new${i}-0`, id: 40 + i, power: 1 }] })); R.pick[r] = []; }
    return R.bots[r];
  };
  let dice = null;
  Object.assign(G, {
    sandbox: (state, fn) => { const real = G.S; G.S = state; try { return fn(); } finally { G.S = real; } },
    awayDice: (seed) => ({ seed: +String(seed).split('|').pop() }), setDice: (d) => { dice = d; }, maxHp: (e) => e.max,
    getMon, allMons: () => [...G.S.mons], underMons: () => [], isLegend: () => false, beingOf: (m) => m && `mon:${m.id}`,
    holdsOne: (list, m) => list.some((u) => getMon(u)?.id === m?.id), eventTeam: (key) => (G.S.eventTeams[key] ||= []),
  });
  Object.assign(g.ns.Adventure, {
    ensure: () => G.S.adv, counterParts: (m) => ({ value: m.power, dot: 0, para: 0 }),
    startRaid: (r) => {
      const S = G.S, R = rec(), chosen = g.ns.Raids.offers(r).filter((o) => (R.pick[r] || []).includes(o.key));
      if (R.done[r] || !(S.eventTeams[`raid:${r}`] || []).some(getMon) || chosen.length < 2) return false;
      R.allies = chosen.flatMap((o) => o.mons.map((m) => ({ ...m })));
      Object.assign(S.adv, { event: { raid: true, reg: r, date }, nodes: [{ type: 'static', raid: true, rate: 2.55 }], node: 0, battle: null });
      return true;
    },
    step: () => {
      const S = G.S, adv = S.adv, hp = 400 + 100 * (dice.seed % 3);
      if (!adv.battle) { adv.battle = { turn: 0, rate: adv.nodes[0].rate, enemies: [{ hp, max: hp }] }; return [{ type: 'battleStart' }]; }
      const b = adv.battle, power = [...S.eventTeams[`raid:${adv.event.reg}`].map(getMon), ...rec().allies].reduce((s, m) => s + (m?.power || 0), 0);
      b.turn++;
      b.enemies[0].hp -= power;
      if (b.enemies[0].hp <= 0) {
        const caught = b.rate > 0;
        if (caught) { rec().done[adv.event.reg] = 1; g.ns.News.share({ k: 'raid' }); }
        g.ns.Raids.emit();
        adv.battle = null;
        return [{ type: caught ? 'capture' : 'raidMiss', success: caught }, { type: 'victory' }];
      }
      if (b.turn >= 4) { adv.battle = null; return [{ type: 'defeat', raid: true }]; }
      return [{ type: 'turn' }];
    },
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, RAID: { UNLOCK: 'Maître', MINE: 2, ALLIES: 2, BOTS: 6, PITY: 150, LEVEL: 100 } });
  g.state.adv.badges.push('Maître');
  g.state.mons.push(...mons);
  g.state.team = [];
  g.state.eventTeams = { 'raid:kanto': held };
  if (raids) g.state.raids = raids;
  return { ...g, posts, emits };
}
const pair = (key, name, a, b) => ({ key, name, mons: [{ uid: `${key}-0`, id: 10 + a, power: a }, { uid: `${key}-1`, id: 11 + b, power: b }] });
test('raids: the best of your two and of the allies offered, the faster of two always winning, friends first of two alike; the save and the news feed stay as they were; Apply puts your two in and picks the allies', async () => {
  // Your two in place (30 each) with the two weak friends picked (20 a pair) take down only the weakest boss. The
  // strongest two (60 each) win every run with any allies: slowly with those two friends, in fewer turns with stronger
  // allies, where two friends' pairs (100 each) do as well as a trainer's (101, a little stronger by matchup). So the
  // faster team has to win over the one with more friends, and the friends over the trainer of two alike. A pending
  // friend's pair is not offered.
  const friends = [
    { uid: 'ash', name: 'Ash', status: 'accepted', raidBy: pair('a', 'Ash', 50, 50).mons },
    { uid: 'misty', name: 'Misty', status: 'pending', raidBy: pair('m', 'Misty', 300, 300).mons },
    { uid: 'brock', name: 'Brock', status: 'accepted', raidBy: pair('b', 'Brock', 50, 50).mons },
    { uid: 'gary', name: 'Gary', status: 'accepted', raidBy: pair('g', 'Gary', 10, 10).mons },
    { uid: 'tracey', name: 'Tracey', status: 'accepted', raidBy: pair('t', 'Tracey', 10, 10).mons },
  ];
  const trainers = [pair('bot-s', 'Strong', 51, 50), ...[1, 2, 3, 4, 5].map((i) => pair(`bot-w${i}`, `Weak ${i}`, 10, 10))];
  const g = raidGame({
    mons: [['a', 60], ['b', 60], ['c', 30], ['d', 30], ['e', 5]].map(([uid, power], i) => ({ uid, id: 101 + i, power })), held: ['c', 'd'], friends,
    raids: { done: {}, pick: { kanto: ['f-gary', 'f-tracey'] }, bots: { kanto: trainers }, botsV: 3, allies: [] },
  });
  const before = JSON.stringify(g.state);
  const res = await battleOf(g, 'raid');
  assert.deepEqual(Array.from(res.best.uids), ['a', 'b']);
  assert.deepEqual(Array.from(res.best.allies).sort(), ['f-ash', 'f-brock']);
  assert.deepEqual([res.best.wins, res.best.turns, res.now.wins], [60, 2, 20]);
  assert.deepEqual(Array.from(res.now.allies), ['f-gary', 'f-tracey']);
  // Nothing caught or posted, the save as it was, and the game's Raids page last redrawn from it
  assert.deepEqual(g.posts, []);
  assert.equal(JSON.stringify(g.state), before);
  assert.equal(g.emits.at(-1), true);
  assert.equal(g.run('btApply("raid:kanto:2026-12-06")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams['raid:kanto']), ['a', 'b']);
  assert.deepEqual(Array.from(g.state.raids.pick.kanto), Array.from(res.best.allies));
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
test('raids: a region whose trainers the game has not drawn in the save waits for you to open it there, the save left as it was; a Battles tab kept from an earlier version opens on Raids', () => {
  for (const raids of [undefined, { done: {}, pick: {}, bots: {}, botsV: 3, allies: [] }]) {
    const g = raidGame({ mons: [{ uid: 'a', id: 101, power: 60 }, { uid: 'b', id: 102, power: 60 }], held: ['a', 'b'], raids });
    const before = JSON.stringify(g.state);
    const f = g.run('btFights().find((x) => x.kind === "raid")');
    assert.deepEqual([f.ready, f.drawn, f.offers.length, g.run(`btOff(btFights().find((x) => x.kind === "raid"))`)], [true, false, 0, true]);
    assert.equal(JSON.stringify(g.state), before);
  }
  assert.equal(game({ stored: { 'cc-btView': '"daily"' } }).run('btView'), 'raid');
  assert.equal(game({ stored: { 'cc-btView': '"tower"' } }).run('btView'), 'raid');
});

// Arceus on a fake game: its World Boss module's state (the shield's second day, damage ×1.5) and its reckoning as the
// game's: a team holds 60 s times the square root of its power over 1300, from 20 s up to 80 s, each Pokémon dealing its
// power for each second held, ±10% by the roll. The module's getters that set the day up in the save, and the attack,
// are counted. Pokémon of the same id are the same Pokémon to the game's rules.
function wbGame({ mons, wb = null }) {
  const calls = [], dur = (P) => Math.min(80, Math.max(20, 60 * Math.sqrt(P / 1300)));
  const plan = (team, boost = 1, r = Math.random()) => {
    const d = dur(team.reduce((s, m) => s + m.power, 0)), rows = team.map((m) => ({ uid: m.uid, id: m.id, dmg: Math.round(m.power * d * (1 + 0.1 * (2 * r - 1)) * boost) }));
    return { dur: d, boost, rows, dmg: rows.reduce((s, x) => s + x.dmg, 0) };
  };
  const g = game({ more: () => ({
    LegendZones: { ZONES: [], ROAM_ZONES: [], leagueOpen: () => false, leagueBest: () => 0 },
    WorldBoss: {
      state: () => ({ phase: 'shield', n: 4, day: 1, boost: 1.5 }), open: () => true, power: (m) => m.power, duration: (t) => dur(t.reduce((s, m) => s + m.power, 0)), plan,
      ...Object.fromEntries(['mine', 'left', 'resting', 'autoTeam', 'why', 'attack'].map((k) => [k, () => { calls.push(k); throw new Error(k); }])),
    },
  }) });
  const G = g.ns.Game, getMon = (u) => G.S.mons.find((m) => m.uid === u);
  Object.assign(G, {
    getMon, beingOf: (m) => m && `mon:${m.id}`, teamApart: () => false, holdsOne: (list, m) => list.some((u) => getMon(u)?.id === m?.id),
    eventTeam: (key) => (G.S.eventTeams[key] ||= []), can: () => 'not here',
  });
  Object.assign(g.ns.CONFIG, { TEAM_SIZE: 6, WORLDBOSS: { PER_DAY: 3, TEAM: 6, SHIELD_DAYS: 3 } });
  g.state.mons.push(...mons);
  g.state.eventTeams = {};
  if (wb) g.state.wb = wb;
  return { ...g, wbCalls: calls };
}
test('Arceus: today\'s attacks left are planned together, past the cap the strongest shared out so the day deals more than the game\'s own picks; who attacked today rests; Apply puts the next team in and keeps it', async () => {
  // Six strong (500) and six weak (250), and the strongest of all attacked today. Two attacks left: the game's own picks
  // put the six strong together, past the cap; three and three hold nearly as long each and deal more in all
  const strong = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `s${i}`, id: 100 + i, power: 500 })), weak = [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `w${i}`, id: 200 + i, power: 250 }));
  const g = wbGame({ mons: [...strong, ...weak, { uid: 'r', id: 300, power: 900 }], wb: { ed: 4, day: 1, used: { r: 1 }, n: 1, dmg: 1 } });
  const before = JSON.stringify(g.state);
  const res = await battleOf(g, 'wb');
  const kinds = (x) => Array.from(x.uids).map((u) => u[0]).sort().join('');
  assert.equal(res.later.length, 1);
  assert.deepEqual([kinds(res.best), kinds(res.later[0])], ['ssswww', 'ssswww']);
  assert.ok(res.total > res.gameTotal, `${res.total} > ${res.gameTotal}`);
  assert.ok(![...res.best.uids, ...res.later[0].uids].includes('r'));
  // With no pick made today, the game sends its own: the six strongest not resting
  assert.deepEqual([res.now.game, Array.from(res.now.uids)], [true, strong.map((m) => m.uid)]);
  assert.deepEqual(g.wbCalls, []);
  assert.equal(JSON.stringify(g.state), before);
  assert.equal(g.run('btApply("wb:4:1")'), true);
  assert.deepEqual(Array.from(g.state.eventTeams.wb), Array.from(res.best.uids));
  assert.deepEqual([g.state.wb.pick, g.state.wb.n, JSON.stringify(g.state.wb.used)], ['4:1', 1, '{"r":1}']);
  assert.ok(g.calls.some((c) => c[0] === 'save'));
});
