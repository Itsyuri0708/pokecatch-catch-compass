import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../pokecatch-catch-compass.user.js', import.meta.url), 'utf8');
// Execute the shipped state machine with an isolated game, clock and storage.
const core = source.slice(source.indexOf('  // ---------- Read-only handle'), source.indexOf('  // ---------- Pokémon names,'));
const tick = source.slice(source.indexOf('  function tick(force)'), source.indexOf('  const start ='));

function game({ queueMode = false, overlap = false, stored = {} } = {}) {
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
    Game: { S: state, time: () => Date.now(), inDex: id => !!state.dex[id], save: () => calls.push(['save']) },
    App: { current: 'adventure' }, CatchUp: { held: false, pending: false, busy: false },
    STORY: {
      CHAPTERS: [{ steps: [dust] }, { steps: [{ ...dust }] }, { steps: [day] }],
      REGIONS: [{ key: 'unova' }], regionOf: () => ({ key: 'unova' }), routeBand: () => [5, 10],
    },
    Adventure: {
      zonePool: node => (node.species || [1]).map(id => ({ id, on: true, pct: 10 })),
      toggleLoop: ch => { adv.loops = adv.loops.includes(ch) ? adv.loops.filter(c => c !== ch) : [...adv.loops, ch]; },
      isLooping: ch => adv.loops.includes(ch),
    },
    DAYTIME: { phase: () => ({ key: phase }) }, WEATHER: { current: () => 'sun' },
    Roaming: { level: () => 100 },
    CONFIG: { ROAMING: { GROUPS: [{ ids: [641, 642], unlock: 'Maître Unys', regions: ['unova'] }, { ids: [243], unlock: 'Maître Johto', regions: ['johto'] }], CATCH: 0.04, MIN_LEVEL: 100 },
    PHENOMENA: { REGIONS: ['unova'], CHANCE: [0.05, 0.1], ITEM: 0.2, KINDS: {
      dust: { bg: ['cave'], pool: { 529: 5, 530: 1, local: 79, evolved: 15 } },
      grass: { bg: ['forest'], pool: { 531: 5, 587: 5, local: 75, evolved: 15 } },
    } } },
    Screens: { adventure: {
      restartChapter: ch => { calls.push(['restart', ch]); adv.nodes = adv.nodes.map(n => ({ ...n })); adv.node = 0; },
      goChapter: ch => { calls.push(['go', ch]); adv.chapter = ch; adv.nodes = [{ type: 'wild', bg: 'cave', name: 'Cave' }]; adv.node = 0; },
    } },
  };
  const document = { hidden: false, title: 'Game', addEventListener() {} };
  const ctx = vm.createContext({
    ns, document, navigator: { language: 'zh-CN' }, console,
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
    Object.freeze(ns);
    checkCatch();
  `, ctx);
  const run = code => vm.runInContext(code, ctx);
  const fire = () => { const next = timers.entries().next().value; assert.ok(next, 'expected scheduled move'); timers.delete(next[0]); next[1].fn(); };
  const catchMon = (id, reg = 'unova') => { if (reg === 'unova') state.mons.push({ id }); state.dex[id] = { regs: { [reg]: true } }; };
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
    ['other screen', g => { g.ns.App.current = 'dex'; }],
    ['automation off', g => { g.run('auto = false; qauto = false'); }],
  ]) test(`${mode}: ${name} during delay cancels the move`, () => {
    const g = game({ queueMode }); g.run('tick()'); change(g); g.fire(); assert.deepEqual(g.calls, []);
  });
}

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
test('capture in another region does not stop the current chapter hunt', () => {
  const g = game(); g.run('queue = [{id:529,reg:"kanto"}]; checkCatch()'); g.catchMon(529, 'kanto');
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
  assert.deepEqual(g.adv.loops, [0]); assert.equal(g.values.get('cc-loopsBackup'), '[2]'); assert.equal(g.timers.size, 0);
});
test('day-only route and its phenomena are unavailable at night, without dropping conditions', () => {
  const g = game(); g.phase('night');
  for (const id of [333, 531]) {
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).on`), false);
    assert.equal(g.run(`chapterSpecies(2).find(s=>s.id===${id}).when.has('day')`), true);
    assert.equal(g.run(`spotIndex([${id}], 'unova').get(${id}).find(s=>s.ch===2).on`), false);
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

const roamGame = opts => { const g = game(opts); g.run('toggleRoam(641)'); return g; };
const roamNode = { type: 'wild', name: 'Cave', bg: 'cave', roamer: 641 };
test('roam: lock follows the roamer to its chapter after a bounded wait', () => {
  const g = roamGame(); g.run('tick()'); assert.match(g.frames.at(-1), /正在跟过去/);
  const delay = [...g.timers.values()][0].ms; assert.ok(delay >= 1500 && delay <= 4000);
  g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('roam: in its chapter, replays only after passing its step', () => {
  const g = roamGame(); g.adv.chapter = 1; g.adv.nodes = [{ ...roamNode }, { type: 'wild', name: 'Cave', bg: 'cave' }];
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /正在跟踪/);
  g.adv.node = 3; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
test('roam: a run built before the move still plays its encounter first', () => {
  const g = roamGame(); g.adv.nodes = [{ type: 'wild', name: 'Cave', bg: 'cave' }, { ...roamNode }];
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /打完再跟/);
  g.adv.node = 2; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('roam: waits while the game moves it and drops a follow made stale by a move', () => {
  const g = roamGame(); g.state.roam.at[641].until = Date.now() - 1;
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /正在换地方/);
  g.state.roam.at[641] = { ch: 1, until: Date.now() + 60000 }; g.run('tick()');
  g.state.roam.at[641] = { ch: 2, until: Date.now() + 60000 }; g.fire(); assert.deepEqual(g.calls, []);
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 2]]);
});
test('roam: a roamer of another region is not chased across regions', () => {
  const g = game(); g.adv.badges.push('Maître Johto'); g.state.roam.at[243] = { ch: 1, until: Date.now() + 60000 };
  g.run('toggleRoam(243); tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /到那个地区后/);
});
test('roam: catch releases the lock and returns once to where it started', () => {
  const g = roamGame(); g.run('auto = false; tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
  g.state.roam.caught.push(641); g.run('checkCatch()');
  assert.equal(g.run('roamLock'), null); assert.equal(g.values.get('cc-roamLock'), 'null'); assert.match(g.run('notice'), /抓到了641/);
  g.run('lastSwitch = 0; tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1], ['go', 0]]);
  g.run('tick()'); assert.equal(g.run('roamReturn'), null); assert.equal(g.timers.size, 0);
});
test('roam: queue mode keeps control after the catch instead of returning', () => {
  const g = roamGame({ queueMode: true }); g.run('tick()'); g.fire();
  g.state.roam.caught.push(641); g.run('checkCatch()');
  assert.equal(g.run('roamReturn'), null); assert.equal(g.run('autoMode()'), 'queue');
});
test('roam: lock survives a page reload', () => {
  const g = game({ stored: { 'cc-roamLock': '641', 'cc-roamFrom': '0' } });
  g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['go', 1]]);
});
test('roam: runs that cannot meet it stop replaying until it moves', () => {
  const g = roamGame(); g.adv.chapter = 1; g.adv.node = 3;
  g.run('emptyRuns = 5; tick()'); g.fire(); assert.deepEqual(g.calls, []);
  g.run('tick()'); assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /等它换地方/);
  g.state.roam.at[641] = { ch: 1, until: Date.now() + 120000 }; g.run('tick()'); g.fire(); assert.deepEqual(g.calls, [['restart', 1]]);
});
for (const [name, change] of [
  ['pause', g => { g.adv.paused = true; }],
  ['hidden tab', g => { g.document.hidden = true; }],
  ['unlock', g => { g.run('toggleRoam(641)'); }],
]) test(`roam: ${name} during delay cancels the follow`, () => {
  const g = roamGame(); g.run('auto = false; tick()'); change(g);
  if (g.timers.size) g.fire();
  assert.deepEqual(g.calls, []);
});
test('roam: newest chapter mid-run is not abandoned', () => {
  const g = roamGame(); g.adv.chapter = 2; g.adv.node = 1; g.run('tick()');
  assert.equal(g.timers.size, 0); assert.match(g.frames.at(-1), /推图中/);
});
test('roam: background hands its chapter to the game loop', () => {
  const g = roamGame(); g.adv.chapter = 1; g.run('onHide()');
  assert.deepEqual(g.adv.loops, [1]); assert.equal(g.values.get('cc-loopsBackup'), '[2]');
});
