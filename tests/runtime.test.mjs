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
  const state = { adv, mons: [], dex: {}, roam: { at: { 641: { ch: 1, until: Date.now() + 600000 } }, caught: [] } };
  const dust = { kind: 'route', name: 'Cave', bg: 'cave', wild: 2, species: [1] };
  const day = { kind: 'route', name: 'White Forest', bg: 'forest', day: true, wild: 2, species: [333] };
  let phase = 'day';
  const ns = {
    EVOLUTIONS: {}, ENCOUNTERS: {}, HABITATS: {}, FORMS: { baseOf: id => id },
    Game: {
      S: state, time: () => Date.now(), inDex: id => !!state.dex[id] && state.mons.some(m => m.id === id), save: () => calls.push(['save']),
      groupOf: reg => reg, withWallet: (_group, fn) => fn(),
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
    CONFIG: { ROAMING: { GROUPS: [{ ids: [641, 642], unlock: 'Maître Unys', regions: ['unova'] }, { ids: [243], unlock: 'Maître Johto', regions: ['johto'] }], CATCH: 0.04, MIN_LEVEL: 100 },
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

// Item replay in chapter 0, whose route is marked with items; this run has item steps 2 and 4
function itemGame(stored = {}) {
  const g = game({ stored: { 'cc-auto': 'false', 'cc-itemAuto': 'true', ...stored } });
  g.ns.STORY.CHAPTERS[0].steps[0].item = true;
  g.adv.nodes = ['wild', 'item', 'wild', 'item', 'wild'].map(type => ({ type, name: 'Cave', bg: 'cave' }));
  return g;
}
test('items: replays only once the run passes its last item step, after a bounded random wait', () => {
  const g = itemGame(); g.adv.node = 3; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /第 4 步之后重玩/);
  g.adv.node = 4; g.run('tick()');
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('items: runs without an item step replay right away until ten in a row pause that chapter', () => {
  const g = itemGame(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }];
  for (let i = 1; i < 10; i++) { g.run('tick()'); g.fire(); assert.equal(g.calls.length, i); }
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
    const g = itemGame(); g.adv.node = 5; setup(g); g.run('tick(); onHide()');
    assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /本章路线没有道具点/); assert.deepEqual(g.adv.loops, [2]);
  }
  const day = itemGame(); day.adv.node = 5; day.ns.STORY.CHAPTERS[2].steps[0].item = true; day.adv.chapter = 2;
  day.run('tick()'); assert.equal(day.timers.size, 1);
});
test('items: a caught chapter target leaves item replay running and names only the catch', () => {
  const g = itemGame(); g.adv.node = 5; g.run('tick()'); g.catchMon(529); g.fire();
  assert.equal(g.run('itemAuto'), true); assert.equal(g.values.get('cc-itemAuto'), 'true');
  assert.equal(g.run('notice'), '抓到了529！'); assert.deepEqual(g.calls, [['restart', 0]]);
});
test('background: item replay hands its chapter to the game loop', () => {
  const g = itemGame(); g.run('onHide()');
  assert.deepEqual(g.adv.loops, [0]); assert.deepEqual(JSON.parse(g.values.get('cc-loopsBackup')).loops, [2]);
});
test('day-only route and its phenomena are unavailable at night, without dropping conditions', () => {
  const g = game(); g.phase('night');
  for (const id of [333, 531]) {
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).on`), false);
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).when.has('day')`), true);
    assert.equal(g.run(`spotIndex('unova').get(${id}).find(s=>s.ch===2).on`), false);
  }
  g.run('queue = [{id:333,reg:"unova"}]'); assert.equal(g.run('queuePlan().pick'), null);
  g.phase('day'); assert.equal(g.run('chapterSpecies(2).find(s=>s.id===333).on'), true);
  assert.equal(g.run('queuePlan().pick.ch'), 2);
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
test('Pokédex: scope and status filters include lost forms but exclude owned and unopened regions', () => {
  const g = dexGame();
  assert.deepEqual(Array.from(g.run('missingDex().map(r => r.id)')), [1, 3, 7]);
  assert.deepEqual(Array.from(g.run('dexFilter="lost"; missingDex().map(r => r.id)')), [1]);
  assert.deepEqual(Array.from(g.run('dexFilter="never"; missingDex().map(r => r.id)')), [3, 7]);
  assert.deepEqual(Array.from(g.run('dexScope="open"; dexFilter="all"; missingDex().map(r => r.id)')), [1, 3, 7, 243, 333]);
  assert.deepEqual(Array.from(g.run('dexScope="johto"; missingDex().map(r => r.id)')), [243, 333]);
});
test('Pokédex: bulk addition preserves priority, includes waiting sources and skips unavailable methods', () => {
  const g = dexGame(); g.run('dexScope="open"; enqueue([333])');
  g.run('enqueue(missingDex().filter(r => r.add != null && !r.queued).map(r => r.add))');
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 333, reg: 'johto' }, { id: 1, reg: 'kanto' }, { id: 7, reg: 'kanto' }]);
  assert.equal(g.run('enqueue([1, 7, 333])'), 0);
  assert.equal(g.run('queuePlan().pick.id'), 333);
  g.catchMon(333, 'johto'); assert.equal(g.run('queuePlan().pick.id'), 1);
  g.catchMon(1, 'kanto'); assert.equal(g.run('queuePlan().pick'), null);
  assert.deepEqual(Array.from(g.run('pendingQueue().map(e => e.id)')), [7]);
});
test('Pokédex: use the game ownership result for Pokémon outside the box and never re-hunt a caught roamer', () => {
  const g = dexGame(); g.run('dexScope="open"');
  const inDex = g.ns.Game.inDex; g.ns.Game.inDex = id => id === 1 || inDex(id); // e.g. daycare, underground or pending trade
  g.adv.badges.push('Maître Johto'); g.state.roam.caught.push(243);
  assert.equal(g.run('missingDex().some(r => r.id===1)'), false);
  assert.equal(g.run('missingDex().find(r => r.id===243).huntable'), false);
  g.run('enqueue([243])'); assert.equal(g.run('pendingQueue().length'), 0);
});
// Caterpie (10) -> Metapod (11, Lv 7) -> Butterfree (12, Lv 10); Pichu (172) -> Pikachu (25) -> Raichu (26) need items.
// Kanto's cave gives Caterpie, a rare wild Metapod and Pikachu; Pichu comes only from Johto.
function evoGame() {
  const g = dexGame(); g.run('dexScope = "open"');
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
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(missingDex().map(r => [r.id, r.add]))')), [[10, 10], [11, 10], [12, 10], [25, 25], [26, 25], [172, 172]]);
  g.run('enqueue(missingDex().filter(r => r.add != null && !r.queued).map(r => r.add))');
  assert.deepEqual(Array.from(g.run('queue.map(e => e.id)')), [10, 25, 172]);
  // The lower form stays queued: evolving it away makes the queue catch another
  g.catchMon(10, 'kanto'); assert.equal(g.run('queuePlan().pick.id'), 25);
  g.state.mons = g.state.mons.filter(m => m.id !== 10); g.catchMon(11, 'kanto');
  assert.equal(g.run('queuePlan().pick.id'), 10);
});
test('queue: evolved entries switch to their lower form in place, once, leaving caught and catchable item forms', () => {
  const g = evoGame(); g.catchMon(12, 'kanto');
  g.run('queue = [11, 172, 12, 26, 25].map(id => ({ id, reg: id === 172 ? "johto" : "kanto" })); saveQueue()');
  assert.equal(g.run('useLowerForms()'), 2);
  assert.deepEqual(JSON.parse(g.values.get('cc-queue')), [{ id: 10, reg: 'kanto' }, { id: 172, reg: 'johto' }, { id: 12, reg: 'kanto' }, { id: 25, reg: 'kanto' }]);
  assert.equal(g.run('useLowerForms()'), 0);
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
test('Pokédex: a historical zone form is spent, but another form and repeatable zones remain huntable', () => {
  const g = zoneGame([386, 144], { foe: 386 });
  g.ns.STORY.REGIONS[0].dex = [1, 99999];
  g.run('NS = { ...NS, POKEDEX: [144, 386, 38601].map(id => ({ id })) }');
  g.state.dex[386] = { regs: { unova: true } }; g.state.dex[144] = { regs: { unova: true } };
  assert.equal(g.run('zoneInfo(386).spent'), true); assert.equal(g.run('zoneInfo(386).open'), false);
  assert.equal(g.run('zoneInfo(144).spent'), false); assert.equal(g.run('zoneInfo(144).open'), true);
  assert.equal(g.run('zoneInfo(38601).spent'), false);
  assert.equal(g.run('missingDex().find(r => r.id === 386).huntable'), false);
  assert.equal(g.run('missingDex().find(r => r.id === 386).add'), null);
  assert.equal(g.run('missingDex().find(r => r.id === 144).add'), 144);
  assert.equal(g.run('missingDex().find(r => r.id === 38601).add'), 38601);
  assert.equal(g.run('queuePlan().pick.id'), 144);
  g.run('queue = []; enqueue(missingDex().filter(r => r.add != null).map(r => r.add))');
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
  g.run('NS = { ...NS, POKEDEX: Object.keys(NS.Game.DEX).map(id => ({ id: +id })) }');
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(missingDex().map(r => [r.id, r.add, r.zone?.state ?? null, r.spot?.req?.[0]?.item ?? null]))')),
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
  const g = game({ queueMode: true, stored: { 'cc-auto': 'true', 'cc-itemAuto': 'true', 'cc-roamLock': '641' } });
  g.run('localStorage.setItem = () => { throw new Error("quota"); }');
  g.state.toolWarn = {}; g.run('tick()');
  assert.equal(g.run('autoMode()'), null);
  for (const key of ['cc-auto', 'cc-qauto', 'cc-itemAuto', 'cc-roamLock']) assert.equal(g.values.has(key), false);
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
  Object.assign(g.ns.Game, { fixedRoll: () => .4, buffMult: () => 1, tierOf: () => ({ key: 'normal' }),
    caughtHere: () => false, capFor: () => 0, isLegend: () => false, DEX: {}, PREVO: {} });
  Object.assign(g.ns.CONFIG, { STAGE_ODDS: [70, 25, 5], MAX_LEVEL: 100, CONDITIONAL_WILD: { RULES: [] } });
  Object.assign(g.ns.STORY, { regionOf: () => ({ key: 'unova', dex: [1, 649] }), firstChapterOf: () => 0, RARE_WILD: {} });
  Object.assign(g.ns.DAYTIME, { indoorNode: () => false });
  Object.assign(g.ns.WEATHER, { encounterMult: () => 1 });
  g.ns.Adventure.habitatKey = n => n.habitat;
  g.adv.nodes = [{ type: 'wild', species: [1], lv: [20, 20] }];
  return g;
}
test('preview: original encounter order and per-entry levels determine the expected species', () => {
  const g = previewGame();
  g.adv.nodes[0].pool = [{ id: 20, w: 1, min: 5, max: 5 }, { id: 1, w: 3, min: 8, max: 8 }];
  g.ns.Game.fixedRoll = () => .1;
  const r = g.run('encounterPreview()[0]');
  assert.equal(r.entries[0].id, 20); assert.equal(r.level, 5); assert.equal(r.kind, 'guess');
});
test('preview: habitat display sorting is reversed before the deterministic draw', () => {
  const g = previewGame(); g.adv.nodes[0].habitat = 'test'; g.ns.HABITATS.test = { base: { 1: 1, 20: 9 } };
  g.ns.Adventure.zonePool = () => [{ id: 20, w: 9, min: 8, max: 8, on: true }, { id: 1, w: 1, min: 5, max: 5, on: true }];
  g.ns.Game.fixedRoll = () => .05;
  const r = g.run('encounterPreview()[0]'); assert.equal(r.entries[0].id, 1); assert.equal(r.level, 5);
});
test('preview: evolution stays probabilistic, weighted by active buffs', () => {
  const g = previewGame(); g.ns.EVOLUTIONS[1] = [{ to: 2, level: 16 }];
  g.ns.Game.tierOf = id => ({ key: id === 2 ? 'rare' : 'normal' }); g.ns.Game.buffMult = k => k === 'rare' ? 2 : 1;
  const r = g.run('encounterPreview()[0]');
  assert.deepEqual(Array.from(r.entries, e => e.id), [1, 2]);
  assert.ok(Math.abs(r.entries[0].p - 70 / 120) < 1e-12);
  assert.ok(Math.abs(r.entries[1].p - 50 / 120) < 1e-12);
});
test('preview: ongoing battle, roamer and static nodes do not consume another wild number', () => {
  const g = previewGame(), numbers = []; g.state.wildN = 9;
  const wild = { type: 'wild', species: [1], lv: [20, 20] };
  g.adv.nodes = [wild, { ...wild, roamer: 641 }, { type: 'static', id: 25, level: 5 }, { ...wild }];
  g.adv.battle = { kind: 'wild', wk: 8, enemies: [{ id: 20, level: 18 }] };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  const before = JSON.stringify(g.state), rows = g.run('encounterPreview()');
  assert.deepEqual(Array.from(rows, r => r.kind), ['known', 'known', 'known', 'guess']);
  assert.deepEqual(Array.from(rows, r => r.entries[0].id), [20, 641, 25, 1]);
  assert.deepEqual(numbers, [9, 9]); assert.equal(JSON.stringify(g.state), before); assert.deepEqual(g.calls, []);
});
test('preview: missing wild counter is derived without initializing the game save', () => {
  const g = previewGame(), numbers = []; g.state.stats = { battles: 17 };
  g.ns.Game.fixedRoll = (key, n) => { numbers.push(n); return .4; };
  g.run('encounterPreview()'); assert.deepEqual(numbers, [17, 17]); assert.equal('wildN' in g.state, false);
});
test('preview: phenomenon draw accounts for the initial level roll and local branch', () => {
  const g = previewGame(); g.adv.nodes[0].phenom = 'dust';
  const slots = [];
  g.ns.Game.fixedRoll = (key, n, slot) => { slots.push(slot); return slot === 2 ? .2 : .4; };
  assert.equal(g.run('encounterPreview()[0].entries[0].id'), 1);
  assert.deepEqual(slots, [0, 1, 2, 3, 4]);
  g.ns.Game.fixedRoll = (key, n, slot) => slot === 2 ? .01 : .4;
  assert.equal(g.run('encounterPreview()[0].entries[0].id'), 529);
});
test('preview: environmental changes recompute predictions and leave automation targets untouched', () => {
  const g = previewGame(); g.adv.nodes[0] = { type: 'wild', special: true, pool: [
    { id: 1, w: 1, min: 5, max: 5, when: ['sun'] }, { id: 20, w: 1, min: 5, max: 5, when: ['rain'] },
  ] };
  assert.equal(g.run('encounterPreview()[0].entries[0].id'), 1);
  g.ns.WEATHER.current = () => 'rain'; assert.equal(g.run('encounterPreview()[0].entries[0].id'), 20);
  assert.deepEqual(Array.from(g.run('picks')), [529]);
});
test('preview: unsupported adventures and broken inputs do not manufacture a prediction', () => {
  const g = previewGame(); g.ns.Game.fixedRoll = () => { throw new Error('unavailable'); };
  const r = g.run('encounterPreview()[0]'); assert.equal(r.kind, 'unknown'); assert.deepEqual(Array.from(r.entries), []);
  g.adv.event = {}; assert.deepEqual(Array.from(g.run('encounterPreview()')), []);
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
    'cc-tab': '"__proto__"', 'cc-previewOpen': '"\\" onfocus=\\"x"', 'cc-auto': '"false"',
  } });
  assert.deepEqual(Array.from(g.run('[extraMin, extraMax, lang, tab, previewOpen, auto, picks.size, queue.length]')),
    [0, 2, 'zh', 'chapter', true, false, 0, 0]);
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
