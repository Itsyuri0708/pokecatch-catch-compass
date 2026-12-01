// ==UserScript==
// @name         Catch Compass
// @name:zh-CN   按图索骥
// @namespace    seal.pokecatch.catchcompass
// @version      2.5.1
// @description  Poke'Catch: see what each chapter lets you catch right now, keep a priority queue of Pokémon to hunt, and let it switch chapters, replay and head back to the newest chapter on its own.
// @description:zh-CN  Poke'Catch：显示本章当前能抓的宝可梦；把想抓的宝可梦排成队列，按优先级自动去能抓的地图、过了目标就重玩，抓完回最新地图推图。
// @license      MIT
// @author       SeaL773
// @match        https://pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @icon         https://pokecatch-online.app/assets/items/poke-ball.png
// @grant        none
// @run-at       document-start
// @noframes
// @homepageURL  https://github.com/SeaL773/pokecatch-catch-compass
// @supportURL   https://github.com/SeaL773/pokecatch-catch-compass/issues
// @downloadURL  https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js
// @updateURL    https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js
// ==/UserScript==

(function runOnVerifiedBuild(start) {
  'use strict';
  // Start only when the verified main script is inserted, before it executes.
  // BUILD and URL are deployment identifiers, not a digest of the response bytes.
  const BUILD = '4821cb9322';
  const MAIN = 'https://pokecatch-online.app/bundle/app.c6e894e455.js';
  const GAME_ORIGIN = 'https://pokecatch-online.app';
  // Covers slow CSS, vendor and language downloads plus boot.js's bounded waits.
  const MAX_WAIT_MS = 180000;
  if (location.origin !== GAME_ORIGIN) return; // pages.dev only redirects to the game origin.
  const mainURL = (node) => {
    const raw = node.tagName === 'SCRIPT' ? node.src
      : node.tagName === 'LINK' && node.rel === 'preload' && node.as === 'script' ? node.href : '';
    if (!raw) return null;
    try {
      const url = new URL(raw);
      return /^\/bundle\/app(?:[.-][^/]*)?\.js$/.test(url.pathname) ? url : null;
    } catch { return null; }
  };
  const verified = (url, script) => window.BUILD === BUILD &&
    (url.href === MAIN || (script && url.href === MAIN + '?r=' + BUILD));
  const warn = () => console.warn('[Catch Compass / 按图索骥] 已停用：游戏构建未验证、加载超时或脚本启动过晚。请更新插件并刷新。Disabled: unverified game build, load timeout or late injection. Update the userscript and reload.');
  if ([...document.scripts].some(mainURL)) { warn(); return; }

  let settled = false;
  let observer = null;
  let deadline = 0;
  const finish = (allowed, quiet) => {
    if (settled) return;
    settled = true;
    if (observer) observer.disconnect();
    clearTimeout(deadline);
    if (allowed) start(); else if (!quiet) warn();
  };
  // Pages without the game's boot script (such as /privacy) are not the game: stop quietly.
  const checkGamePage = () => {
    if (window.BUILD === undefined && !document.querySelector('script[src*="/boot.js"]')) finish(false, true);
  };
  // Returns true once a verdict has been reached.
  const inspect = (nodes) => {
    let found = false;
    for (const node of nodes) {
      if (!node.isConnected) continue;
      const url = mainURL(node);
      if (!url) continue;
      const script = node.tagName === 'SCRIPT';
      if (!verified(url, script) || (script && found)) { finish(false); return true; }
      if (script) found = true;
    }
    if (found) finish(true);
    return found;
  };
  // A userscript-manager start after boot.js but before the main script is still early enough.
  if (inspect(document.querySelectorAll('link[rel="preload"][as="script"]'))) return;
  observer = new MutationObserver((records) => {
    const nodes = new Set();
    for (const record of records) {
      if (record.type === 'attributes') nodes.add(record.target);
      else for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        nodes.add(node);
        node.querySelectorAll('script[src], link[rel="preload"][as="script"]').forEach((child) => nodes.add(child));
      }
    }
    inspect(nodes);
  });
  deadline = setTimeout(() => finish(false), MAX_WAIT_MS);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href', 'rel', 'as'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkGamePage, { once: true });
  else checkGamePage();
})(function () {
  'use strict';
  if (window.__catchCompass) return;
  window.__catchCompass = true;

  // ---------- Read-only handle on the game's module table ----------
  // Forward freeze unchanged and retain the module table once. Keep the same callable
  // for this document: restoring it later would invalidate references held by the game.
  let NS = null, listening = true;
  const isNamespace = (o) => !!o && typeof o === 'object' &&
    'STORY' in o && 'Adventure' in o && 'Game' in o && 'DAYTIME' in o && 'WEATHER' in o;
  Object.freeze = new Proxy(Object.freeze, {
    apply(target, receiver, args) {
      const result = Reflect.apply(target, receiver, args);
      if (listening && isNamespace(result)) {
        NS = result;
        listening = false;
        try { if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS; } catch {}
      }
      return result;
    },
  });

  // ---------- Text ----------
  const TEXT = {
    zh: {
      title: '按图索骥', tabChapter: '本章', tabQueue: '队列',
      step: (a, b) => `第 ${a}/${b} 步`, indoor: '室内', clear: '无特殊天气',
      now: '本章现在能抓', other: '换时间或天气才有', route: '本轮路线',
      clearPicks: '清空', uncaught: '未收录', pickHint: '点宝可梦设为目标，再点一次取消',
      last: (s, n) => `目标最后在第 ${s} 步，还剩 ${n} 步`, lastHere: '这一步是最后的目标',
      noneAhead: '后面没有目标了', noneChapter: '这个时间和天气下本章没有目标', noPicks: '点上面的宝可梦设为目标',
      auto: '过了目标自动重玩本章', extra: '目标之后再打', extraUnit: '步',
      willReplay: (s) => `本轮会在第 ${s} 步之后重玩`, restarted: (n) => `已自动操作 ${n} 次`,
      waitScreen: '回到冒险界面后继续', special: '活动、联盟、塔和传说区域里不计算',
      loading: '等游戏加载…', noHook: '没接上游戏，请刷新页面', paused: '连续几轮路线里都没有目标，已暂停自动重玩',
      gamePaused: '游戏已暂停，自动操作等待恢复',
      caught: '已收录', target: '目标', replayAt: '重玩点',
      got: (n) => `抓到了${n}！已关闭自动重玩，游戏会接着往下打`,
      types: { wild: '野生', static: '定点', trainer: '训练家', item: '道具', heal: '回复', gym: '道馆' },
      qAuto: '按队列自动抓', qSearch: '搜宝可梦加入队列',
      qEmpty: '在图鉴里点「加入队列」，或在上面搜索', qClearDone: '清掉已抓到的',
      qDone: '已抓到', qNow: (c) => `现在能抓 · ${c}`, qActive: (c) => `正在抓 · ${c}`,
      qNeed: (w, c) => `要 ${w} · ${c}`, qNowhere: '已解锁的地图里抓不到',
      qHunting: (n, c) => `正在抓${n} · ${c}`, qWaitFront: (n) => `推图中，这一轮打完再去抓${n}`,
      qIdle: '队列里暂时没有能抓的，推最新章节中', qAllDone: '队列都抓完了，推最新章节中', qOtherReg: (r) => `在${r}，不会跨地区去抓`, qFrontOther: '最新章节在别的地区，先留在这里',
      qCaptureOff: '游戏的自动捕捉没开，抓不到', qGot: (n, k) => `抓到了${n}！队列还剩 ${k} 只`,
      qGotAll: (n) => `抓到了${n}！队列都抓完了，回去推最新章节`, queueOn: '队列模式开着，本章的自动重玩由队列接管',
      dexAdd: '＋ 加入队列', dexIn: '✓ 已在队列', drag: '拖动排序',
      phenom: '现象', rare: '稀有', phKinds: { grass: '摇晃的草丛', dust: '尘土飞扬', shadow: '掠过的影子', ripple: '水面涟漪' },
      noPhenom: '这一轮没有能出目标的野生现象', qPhenom: (k, c) => `现象 · ${k} · ${c}`,
      tabRoam: '游荡', roamNone: '还没有解锁游荡神兽：打败对应地区的冠军后才会出现',
      roamHint: (lv, p) => `锁定后会自动去它所在的章节，过了它就重玩；它换地方后自动跟过去，刷新页面后也会继续。只在你当前所在的地区跟踪。要打赢 Lv.${lv} 的它，才有一次 ${p}% 的捕捉机会（捕捉加成会提高；有大师球时游戏会自动用掉）。`,
      roamLock: '锁定', roamLocked: '已锁定', roamAt: (c, m) => `${c} · 约 ${m} 分钟后换地方`, roamMoving: '正在换地方…',
      roamOtherReg: (r) => `在${r}，你到那个地区后才会跟踪`, roamHunting: (n, c) => `正在跟踪${n} · ${c}`,
      roamGoing: (n, c) => `${n}在${c}，正在跟过去`, roamFinish: (n) => `这一轮还会遇到${n}，打完再跟`,
      roamNoNode: (n) => `这一章现在遇不到${n}，等它换地方`, roamGot: (n) => `抓到了${n}！已解除锁定`,
      roamBack: (c) => `回到锁定前的章节 · ${c}`, roamHere: '游荡',
      noTargets: '还没有设目标', qNoneHere: '队列里没有这一章现在能抓的', roamNoneHere: '这一章现在没有游荡神兽',
      roamAway: (n, c) => `${n}现在在${c}`, roamNotRun: (n) => `这一轮路线上没有${n}`,
      atName: (n, s, k) => `${n}在第 ${s} 步，还剩 ${k} 步`, hereName: (n) => `${n}就在这一步`, replayAfter: (s) => `第 ${s} 步后重玩`,
    },
    en: {
      title: 'Catch Compass', tabChapter: 'Chapter', tabQueue: 'Queue',
      step: (a, b) => `Step ${a}/${b}`, indoor: 'Indoors', clear: 'No weather',
      now: 'Catchable here now', other: 'Needs another time or weather', route: 'This run',
      clearPicks: 'Clear', uncaught: 'Not caught', pickHint: 'Click a Pokémon to target it, click again to drop it',
      last: (s, n) => `Last target at step ${s}, ${n} to go`, lastHere: 'This is the last target step',
      noneAhead: 'No targets ahead', noneChapter: 'No targets here at this time and weather', noPicks: 'Click a Pokémon above to target it',
      auto: 'Replay the chapter after the targets', extra: 'Keep going for', extraUnit: 'more steps',
      willReplay: (s) => `This run replays after step ${s}`, restarted: (n) => `${n} automatic moves`,
      waitScreen: 'Continues when you return to Adventure', special: 'Not tracked in events, leagues, the tower or legend zones',
      loading: 'Waiting for the game…', noHook: 'Could not attach to the game. Reload the page.', paused: 'Several runs in a row had no targets, so auto replay is paused',
      gamePaused: 'Game paused; automatic moves wait until it resumes',
      caught: 'Caught', target: 'Target', replayAt: 'Replay point',
      got: (n) => `Caught ${n}! Auto replay is off, the run carries on`,
      types: { wild: 'Wild', static: 'Static', trainer: 'Trainer', item: 'Item', heal: 'Heal', gym: 'Gym' },
      qAuto: 'Hunt the queue automatically', qSearch: 'Search a Pokémon to queue',
      qEmpty: 'Use "Add to queue" in the Pokédex, or search above', qClearDone: 'Clear caught',
      qDone: 'Caught', qNow: (c) => `Catchable now · ${c}`, qActive: (c) => `Hunting · ${c}`,
      qNeed: (w, c) => `Needs ${w} · ${c}`, qNowhere: 'Not in any unlocked chapter',
      qHunting: (n, c) => `Hunting ${n} · ${c}`, qWaitFront: (n) => `Finishing this run first, then ${n}`,
      qIdle: 'Nothing in the queue is catchable now, pushing the newest chapter', qAllDone: 'Queue done, pushing the newest chapter', qOtherReg: (r) => `Queued for ${r}; won't cross regions`, qFrontOther: 'The newest chapter is in another region, staying here',
      qCaptureOff: "The game's auto capture is off, so nothing gets caught", qGot: (n, k) => `Caught ${n}! ${k} left in the queue`,
      qGotAll: (n) => `Caught ${n}! Queue done, heading back to the newest chapter`, queueOn: 'Queue mode is on and handles replays',
      dexAdd: '+ Add to queue', dexIn: '✓ In queue', drag: 'Drag to reorder',
      phenom: 'Phenomenon', rare: 'Rare', phKinds: { grass: 'Rustling grass', dust: 'Dust cloud', shadow: 'Passing shadow', ripple: 'Rippling water' },
      noPhenom: 'No wild phenomenon in this run can give a target', qPhenom: (k, c) => `Phenomenon · ${k} · ${c}`,
      tabRoam: 'Roamers', roamNone: 'No roaming legendaries yet: they appear after you beat that region’s Champion',
      roamHint: (lv, p) => `Locking sends you to its chapter and replays right after its step; when it moves, tracking follows it, also after a page reload. Only within your current region. Each win against it (Lv. ${lv}) gives one ${p}% catch chance (raised by capture boosts; the game uses a Master Ball automatically if you have one).`,
      roamLock: 'Lock', roamLocked: 'Locked', roamAt: (c, m) => `${c} · moves in about ${m} min`, roamMoving: 'Moving…',
      roamOtherReg: (r) => `In ${r}; tracking starts once you are there`, roamHunting: (n, c) => `Tracking ${n} · ${c}`,
      roamGoing: (n, c) => `${n} is in ${c}, following`, roamFinish: (n) => `${n} is still ahead in this run; following after it`,
      roamNoNode: (n) => `${n} can’t be met here right now; waiting for it to move`, roamGot: (n) => `Caught ${n}! Lock released`,
      roamBack: (c) => `Heading back to where the lock started · ${c}`, roamHere: 'Roaming',
      noTargets: 'No targets yet', qNoneHere: 'Nothing in the queue is catchable in this chapter now', roamNoneHere: 'No roaming legendary in this chapter now',
      roamAway: (n, c) => `${n} is in ${c} now`, roamNotRun: (n) => `${n} is not on this run`,
      atName: (n, s, k) => `${n} at step ${s}, ${k} to go`, hereName: (n) => `${n} is at this step`, replayAfter: (s) => `replays after step ${s}`,
    },
  };

  // ---------- Settings ----------
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('cc-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('cc-' + k, JSON.stringify(v)); } catch {} },
  };
  const gameLang = (() => { try { return localStorage.getItem('pokecatch.lang'); } catch { return null; } })();
  let lang = store.get('lang', /^zh/.test(gameLang || navigator.language) ? 'zh' : 'en');
  let tab = store.get('tab', 'chapter');
  let picks = new Set(store.get('picks', []));
  let queue = store.get('queue', []);
  let auto = store.get('auto', false);
  let qauto = store.get('qauto', false);
  let extraMin = store.get('extraMin', 0);
  let extraMax = store.get('extraMax', 2);
  // Roaming lock: the roamer being followed, the chapter you were in when locking, and a pending trip back after a catch
  let roamLock = store.get('roamLock', null), roamFrom = store.get('roamFrom', null), roamReturn = store.get('roamReturn', null);
  const T = () => TEXT[lang];
  const saveQueue = () => { cancelQueued(); emptyRuns = 0; store.set('queue', queue); };

  // ---------- Game helpers ----------
  const tr = (s) => { try { return NS._t ? NS._t(s) : s; } catch { return s; } };
  const CATCH_TYPES = new Set(['wild', 'static']);
  const ADV = () => NS?.Game?.S?.adv;
  const special = (adv) => !!(adv.event || adv.zone || adv.league || adv.tower);
  const onAdventure = () => NS.App?.current === 'adventure';
  const inDex = (id) => { try { return !!NS.Game.inDex(id); } catch { return false; } };
  // Each region keeps its own Pokédex and box; the game's auto capture only skips species owned in the current region
  const regionOfCh = (ch) => { try { return NS.STORY.regionOf(ch)?.key || null; } catch { return null; } };
  const curRegion = () => regionOfCh(ADV().chapter);
  const regionName = (reg) => tr(NS.STORY.REGIONS?.find((r) => r.key === reg)?.name || reg || '');
  const regCaught = (id, reg) => { try { return !!NS.Game.S.dex?.[id]?.regs?.[reg]; } catch { return false; } };
  const caughtHere = (id) => regCaught(id, curRegion());
  const chapterName = (ch) => tr(NS.STORY.CHAPTERS[ch]?.name || '');

  function poolOfNode(node, ch) {
    if (!node) return [];
    if (node.type === 'static') return node.id ? [{ id: node.id, on: true }] : [];
    if (node.type !== 'wild') return [];
    // A free roamer takes precedence over both the regular and phenomenon encounter pools.
    if (node.roamer && roamFree(node.roamer)) return [{ id: node.roamer, on: true }];
    let pool = [];
    try { pool = NS.Adventure.zonePool(node, ch, true, null, true) || []; } catch {}
    if (!node.phenom) return pool;
    // A wild phenomenon can also give its own species; which one is only drawn when the battle starts
    const extra = [...phenomSpecies(node.phenom, node.phenomW, weatherAt(node, ch)).keys()]
      .filter((id) => !pool.some((e) => e.on && e.id === id)).map((id) => ({ id, on: true, ph: node.phenom }));
    return [...pool, ...extra];
  }
  function stepWhen(step) {
    if (!(step.day || step.night) || !NS.DAYTIME) return [];
    return (NS.DAYTIME.phase().key === 'night') !== !!step.night ? [step.night ? 'night' : 'day'] : [];
  }
  function stepPool(ch, steps, i) {
    try {
      const pool = NS.Adventure.zonePool({ ...steps[i], lv: NS.STORY.routeBand(ch, i, steps.length) }, ch, true, null, true) || [];
      const when = stepWhen(steps[i]);
      return when.length ? pool.map((e) => ({ ...e, on: false, when: [...new Set([...when, ...(e.when || [])])] })) : pool;
    } catch { return []; }
  }

  // Every species one chapter can give, with whether it shows up right now.
  // ph marks species only a phenomenon adds here (rare).
  function chapterSpecies(ch) {
    const steps = (NS.STORY.CHAPTERS[ch]?.steps || []).filter((s) => s.kind === 'route');
    const out = new Map();
    steps.forEach((step, i) => {
      if (step.wild === 0) return;
      for (const e of stepPool(ch, steps, i)) {
        const m = out.get(e.id) || { id: e.id, on: false, when: new Set() };
        if (e.on) m.on = true; else (e.when || []).forEach((w) => m.when.add(w));
        out.set(e.id, m);
      }
    });
    steps.forEach((step) => {
      const kind = phenomKind(step, ch);
      if (!kind) return;
      const blocked = stepWhen(step);
      const add = (id, w) => {
        let m = out.get(id);
        if (m && m.on && !m.ph) return;   // a regular encounter here already gives it
        if (!m) out.set(id, (m = { id, on: false, when: new Set(), ph: kind }));
        if (w || blocked.length) { if (!m.on) { blocked.forEach((k) => m.when.add(k)); if (w) m.when.add(w); } return; }
        m.on = true; m.ph = kind;
      };
      const now = weatherAt(step, ch);
      for (const id of phenomSpecies(kind, step.phenom, now).keys()) add(id);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0) add(+id, w);
      }
    });
    return [...out.values()];
  }

  // Where each wanted species can be caught, across every unlocked chapter (cached per minute)
  let spotCache = { key: '', map: new Map() };
  function spotIndex(ids, reg) {
    const adv = ADV();
    const unlocked = adv.unlocked | 0;
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const key = [reg, unlocked, adv.chapter, phase, Math.floor(Date.now() / 60000), [...ids].sort((a, b) => a - b).join(',')].join('|');
    if (spotCache.key === key) return spotCache.map;
    const want = new Set(ids);
    const map = new Map();
    const CH = NS.STORY.CHAPTERS;
    for (let ch = 0; ch <= unlocked && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((step, i) => {
        if (step.wild === 0) return;
        for (const e of stepPool(ch, steps, i)) {
          if (!want.has(e.id)) continue;
          const list = map.get(e.id) || [];
          let r = list.find((x) => x.ch === ch);
          if (!r) { r = { ch, on: false, pct: 0, when: new Set() }; list.push(r); map.set(e.id, list); }
          if (e.on) { r.on = true; r.pct = Math.max(r.pct, e.pct || 0); } else (e.when || []).forEach((w) => r.when.add(w));
        }
      });
      // Phenomenon-only spots, used where no regular encounter gives the species
      steps.forEach((step) => {
        const kind = phenomKind(step, ch);
        if (!kind) return;
        const blocked = stepWhen(step);
        const add = (id, share, w) => {
          if (!want.has(id)) return;
          const list = map.get(id) || [];
          let r = list.find((x) => x.ch === ch);
          if (r && r.on && !r.ph) return;
          if (!r) { r = { ch, on: false, pct: 0, when: new Set(), ph: kind }; list.push(r); map.set(id, list); }
          if (w || blocked.length) { if (!r.on) { blocked.forEach((k) => r.when.add(k)); if (w) r.when.add(w); } return; }
          r.on = true; r.ph = kind;
          r.pct = 1 - (1 - r.pct) * (1 - phenomRun() * share);   // rough chance per run, far below any regular spot
        };
        const now = weatherAt(step, ch);
        for (const [id, share] of phenomSpecies(kind, step.phenom, now)) add(id, share);
        for (const [w, pool] of Object.entries(step.phenom || {})) {
          if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0) add(+id, 0, w);
        }
      });
    }
    spotCache = { key, map };
    return map;
  }

  function weatherAt(node, ch) {
    if (!node) return null;
    const step = (NS.STORY.CHAPTERS[ch]?.steps || []).find((s) => s.kind === 'route' && s.name === node.name);
    try {
      return NS.WEATHER.current({ ch, name: node.name, bg: node.bg, climate: step?.climate, indoor: step?.indoor, areas: node.areas });
    } catch { return null; }
  }
  const cond = (k) => { try { const c = NS.DAYTIME.cond(k); return { icon: c.icon, name: tr(c.name) }; } catch { return { icon: '', name: k }; } };
  const weatherInfo = (k) => { try { const i = NS.WEATHER.info(k); return { key: k, icon: i.icon, name: tr(i.name) }; } catch { return { key: k, ...cond(k) }; } };

  // ---------- Phenomena: rustling grass, dust clouds, passing shadows, rippling water ----------
  // Every node of a run is fixed when the run starts. In a phenomenon region, a step with wild Pokémon
  // may turn one of its wild nodes into a phenomenon (node.phenom); some of those are items instead.
  // The species is only drawn when the battle starts: the kind's own species, the step's weather extras,
  // or the step's usual Pokémon. Like the game's Pokédex, only the species a phenomenon adds are tracked.
  const PH_ICON = (k) => `assets/ui/phenom-${k}.svg`;
  const PH_EMPTY_RUNS = 100;   // runs without a matching phenomenon are common; pause only after this many
  const PHENOM = () => { try { return NS.CONFIG?.PHENOMENA || null; } catch { return null; } };
  function phenomKind(step, ch) {
    const P = PHENOM();
    if (!P || !step?.wild || !P.REGIONS?.includes(regionOfCh(ch))) return null;
    return Object.entries(P.KINDS || {}).find(([, v]) => v?.bg?.includes(step.bg))?.[0] || null;
  }
  // Species a phenomenon of this kind can add, with their share of its encounters
  function phenomSpecies(kind, extra, weather) {
    const P = PHENOM();
    const all = [...Object.entries(P?.KINDS?.[kind]?.pool || {}), ...Object.entries((weather && extra?.[weather]) || {})];
    const total = all.reduce((a, [, w]) => a + (+w || 0), 0) || 1;
    const out = new Map();
    for (const [k, w] of all) if (/^\d+$/.test(k) && +w > 0) out.set(+k, (out.get(+k) || 0) + w / total);
    return out;
  }
  // Average chance that one step's phenomenon is a wild one
  const phenomRun = () => { const P = PHENOM(); return P ? ((+P.CHANCE?.[0] || 0) + (+P.CHANCE?.[1] || 0)) / 2 * (1 - (+P.ITEM || 0)) : 0; };
  const phIcon = (k, cls = 'cc-phq') => (k ? `<img class="${cls}" src="${PH_ICON(k)}" alt="">` : '');
  // True when the targets catchable here right now only come from phenomena
  const onlyPhenom = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length > 0 && hit.every((s) => s.ph); };

  // Extra steps to play after the last target, picked once per run
  const runExtra = new WeakMap();
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function extraFor(nodes) {
    if (!runExtra.has(nodes)) runExtra.set(nodes, randInt(Math.min(extraMin, extraMax), Math.max(extraMin, extraMax)));
    return runExtra.get(nodes);
  }

  // The current run, measured against a set of target species
  function runInfo(targets) {
    const adv = ADV();
    const ch = adv.chapter;
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [];
    const cur = Math.max(0, adv.node | 0);
    const pools = nodes.map((n) => poolOfNode(n, ch));
    const hits = pools.map((p) => p.filter((e) => e.on && targets.has(e.id)).map((e) => e.id));
    let last = -1;
    hits.forEach((h, i) => { if (h.length) last = i; });
    return { adv, ch, nodes, cur, pools, hits, last, extra: extraFor(nodes) };
  }
  // A run with no target at all replays right away; otherwise after the last target plus the extra steps
  const replayAt = (r) => (r.last < 0 ? -1 : r.last + r.extra);
  const emptyLimit = (phenomOnly) => (phenomOnly ? PH_EMPTY_RUNS : 5);

  // ---------- Queue planning ----------
  // Queue entries are { id, reg }: the species and the region it should be caught in
  function normQueue() {
    if (!queue.some((e) => typeof e !== 'object')) return;
    const reg = curRegion();
    queue = queue.map((e) => (typeof e === 'object' ? e : { id: +e, reg }));
    saveQueue();
  }
  const isDone = (e) => regCaught(e.id, e.reg);
  const inQueue = (id, reg) => queue.some((e) => e.id === id && e.reg === reg);
  const pendingQueue = () => queue.filter((e) => !isDone(e));
  const skipUntil = new Map();   // `${id}:${ch}` -> time; set when a chapter keeps giving runs without the target
  function queuePlan() {
    const reg = curRegion();
    const pending = pendingQueue().filter((e) => e.reg === reg).map((e) => e.id);
    if (!pending.length) return { pending, idx: new Map(), pick: null };
    const idx = spotIndex(pending, reg);
    const curCh = ADV().chapter;
    for (const id of pending) {
      const spots = (idx.get(id) || []).filter((r) => r.on && !((skipUntil.get(id + ':' + r.ch) || 0) > Date.now()));
      if (!spots.length) continue;
      const best = spots.slice().sort((a, b) => b.pct - a.pct || a.ch - b.ch)[0];
      const here = spots.find((r) => r.ch === curCh);
      const spot = here && here.pct >= best.pct * 0.5 ? here : best;   // stay put unless another chapter is much better
      return { pending, idx, pick: { id, ch: spot.ch, ph: spot.ph || null } };
    }
    return { pending, idx, pick: null };
  }
  // Queued species that are catchable right now in a given chapter
  const queueTargetsIn = (plan, ch) => new Set(plan.pending.filter((id) => (plan.idx.get(id) || []).some((r) => r.ch === ch && r.on)));

  // ---------- Roaming legendaries ----------
  // The game keeps each roamer's chapter in the save (S.roam.at[id] = { ch, until }) and shows it on its own map.
  // Every run in that chapter puts the roamer on one outdoor wild node. Once `until` passes, the game's 30-second
  // weather tick moves it to a random chapter of its region. Read the save only; never call Roaming.update().
  const ROAM = () => { try { return NS.CONFIG?.ROAMING || null; } catch { return null; } };
  const gameNow = () => { try { return NS.Game.time(); } catch { return Date.now(); } };
  function roamInfo(id) {
    const g = ROAM()?.GROUPS?.find((x) => x.ids?.includes(id)) || null;
    const S = NS.Game.S, R = S.roam || {};
    const unlocked = !!g && (typeof g.unlock === 'string' ? !!S.adv?.badges?.includes(g.unlock) : !!S.dex?.[g.unlock]);
    return { id, regions: g?.regions || [], unlocked, caught: !!R.caught?.includes(id), at: R.at?.[id] || null };
  }
  const roamFree = (id) => { const r = roamInfo(id); return r.unlocked && !r.caught; };
  const roamList = () => (ROAM()?.GROUPS || []).flatMap((g) => g.ids.map(roamInfo)).filter((r) => r.unlocked);
  // The chapter where a free roamer of your current region can be met now; null while it moves
  function roamChapter(id) {
    const r = roamInfo(id);
    return r.unlocked && !r.caught && r.at && r.at.until > gameNow() && r.regions.includes(curRegion()) ? r.at.ch : null;
  }

  // ---------- Automatic moves ----------
  let replays = 0, emptyRuns = 0, pausedByGuard = false, status = '', queued = null, lastSwitch = 0, roamWait = null;
  // A roaming lock takes over from the queue, and the queue from chapter replays
  const autoMode = () => (roamLock != null || roamReturn != null ? 'roam' : qauto ? 'queue' : auto ? 'chapter' : null);
  function canAutomate() {
    const adv = ADV(), catchUp = NS?.CatchUp, mode = autoMode();
    if (!mode || !adv || document.hidden || restoring || catchUp?.held || catchUp?.pending || catchUp?.busy || adv.paused || special(adv)) return false;
    return mode === 'roam' || (mode === 'queue' ? adv.capture?.on !== false : !pausedByGuard && picks.size > 0);
  }
  function schedule(kind, ch, stillValid) {
    if (queued || !canAutomate() || !onAdventure()) return;
    const source = ADV(), nodes = source.nodes, chapter = source.chapter, mode = autoMode();
    queued = setTimeout(() => {
      queued = null;
      try {
        // Catch registration can change between watcher ticks and this callback.
        checkCatch();
        const adv = ADV();
        if (!canAutomate() || !onAdventure() || autoMode() !== mode || adv.nodes !== nodes || adv.chapter !== chapter || !stillValid()) return;
        if (kind === 'go') NS.Screens.adventure.goChapter(ch);
        else NS.Screens.adventure.restartChapter(ch);
        replays++;
        lastSwitch = Date.now();
      } catch {}
    }, randInt(1500, 4000));
  }
  const cancelQueued = () => { clearTimeout(queued); queued = null; };

  function chapterTick(m) {
    if (!auto || qauto || !m || m.special) return;
    if (pausedByGuard) { status = T().paused; return; }
    if (m.adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    if (!m.targetNow) { cancelQueued(); return; }
    const after = replayAt(m);
    if (m.cur <= after) { if (m.last >= 0) emptyRuns = 0; status = T().willReplay(after + 1); return; }
    if (!onAdventure()) { status = T().waitScreen; return; }
    const nodes = m.nodes, ch = m.ch, limit = emptyLimit(m.phOnly);
    schedule('restart', ch, () => {
      const r = runInfo(picks);
      if (r.nodes !== nodes || r.ch !== ch || r.cur <= replayAt(r)) return false;
      if (r.last < 0 && !chapterSpecies(ch).some((s) => s.on && picks.has(s.id))) return false;
      if (r.last === -1 && ++emptyRuns > limit) { pausedByGuard = true; status = T().paused; return false; }
      return true;
    });
  }

  function queueTick() {
    const adv = ADV();
    if (!qauto) return;
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.capture && adv.capture.on === false) { cancelQueued(); status = T().qCaptureOff; return; }
    const plan = queuePlan();
    const frontier = Math.min(adv.unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    if (!plan.pick) {
      status = pendingQueue().length ? T().qIdle : T().qAllDone;
      if (adv.chapter !== frontier && regionOfCh(frontier) !== regionOfCh(adv.chapter)) { status = T().qFrontOther; return; }
      if (adv.chapter !== frontier && !NS.STORY.CHAPTERS[frontier]?.league) {
        if (!onAdventure()) { status = T().waitScreen; return; }
        if (Date.now() - lastSwitch > 15000) schedule('go', frontier, () =>
          Math.min(ADV().unlocked | 0, NS.STORY.CHAPTERS.length - 1) === frontier &&
          regionOfCh(frontier) === curRegion() && !queuePlan().pick);
      }
      return;
    }
    const { id, ch } = plan.pick;
    const name = rawName(id), cname = chapterName(ch);
    if (adv.chapter !== ch) {
      // Never pull you off the newest chapter mid-run: switching chapters resets the run to step 1
      if (adv.chapter === frontier && (adv.node | 0) > 0) { status = T().qWaitFront(name); return; }
      status = T().qHunting(name, cname);
      if (!onAdventure()) { status = T().waitScreen; return; }
      if (Date.now() - lastSwitch < 15000) return;
      schedule('go', ch, () => {
        const a = ADV(), next = queuePlan().pick;
        const latest = Math.min(a.unlocked | 0, NS.STORY.CHAPTERS.length - 1);
        return next?.id === id && next.ch === ch && !(a.chapter === latest && (a.node | 0) > 0);
      });
      return;
    }
    // In the right chapter: replay after the last step that still has something from the queue
    const targets = queueTargetsIn(plan, ch);
    const r = runInfo(targets);
    const after = replayAt(r);
    status = T().qHunting(name, cname);
    if (r.cur <= after) { if (r.last >= 0) emptyRuns = 0; return; }
    if (!onAdventure()) { status = T().waitScreen; return; }
    const nodes = r.nodes;
    schedule('restart', ch, () => {
      const a = ADV(), fresh = queuePlan();
      if (a.nodes !== nodes || a.chapter !== ch || fresh.pick?.id !== id || fresh.pick.ch !== ch) return false;
      const rr = runInfo(queueTargetsIn(fresh, ch));
      if (rr.cur <= replayAt(rr)) return false;
      if (rr.last === -1 && ++emptyRuns > emptyLimit(!!fresh.pick.ph)) { skipUntil.set(id + ':' + ch, Date.now() + 10 * 60000); emptyRuns = 0; return false; }
      return true;
    });
  }

  // ---------- Roaming lock: follow one roamer while it moves ----------
  const saveRoam = () => { store.set('roamLock', roamLock); store.set('roamFrom', roamFrom); store.set('roamReturn', roamReturn); };
  function toggleRoam(id) {
    cancelQueued(); emptyRuns = 0; roamWait = null;
    if (roamLock === id) { roamLock = null; roamFrom = null; }
    else { roamLock = id; roamFrom = ADV()?.chapter ?? null; }
    roamReturn = null;
    saveRoam();
  }
  function onRoamCaught(id) {
    cancelQueued(); emptyRuns = 0; roamWait = null;
    const adv = ADV();
    // The queue decides where to go next by itself; otherwise go back once to where the lock started
    roamReturn = !qauto && roamFrom != null && roamFrom !== adv.chapter && regionOfCh(roamFrom) === curRegion() ? roamFrom : null;
    roamLock = null; roamFrom = null;
    saveRoam();
    announce(T().roamGot(rawName(id)));
  }
  function roamTick() {
    const adv = ADV(), t = T();
    if (special(adv)) { cancelQueued(); status = t.special; return; }
    if (adv.paused) { cancelQueued(); status = t.gamePaused; return; }
    const frontier = Math.min(adv.unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    if (roamLock == null) {
      const back = roamReturn;
      if (adv.chapter === back || back > frontier || regionOfCh(back) !== curRegion()) { roamReturn = null; saveRoam(); return; }
      status = t.roamBack(chapterName(back));
      if (!onAdventure()) { status = t.waitScreen; return; }
      if (Date.now() - lastSwitch >= 15000) schedule('go', back, () => roamLock == null && roamReturn === back);
      return;
    }
    const id = roamLock, name = rawName(id), info = roamInfo(id);
    if (info.caught) { onRoamCaught(id); return; }
    if (!info.regions.includes(curRegion())) { cancelQueued(); status = t.roamOtherReg(regionName(info.regions[0])); return; }
    const target = new Set([id]), r = runInfo(target), ch = roamChapter(id);
    const midFrontier = () => ADV().chapter === frontier && (ADV().node | 0) > 0;
    if (adv.chapter !== ch) {
      // A run built before the move still meets the roamer on its node: play that encounter first
      if (r.last >= r.cur) { status = t.roamFinish(name); return; }
      if (ch == null) { cancelQueued(); status = t.roamMoving; return; }
      if (midFrontier()) { status = t.qWaitFront(name); return; }
      status = t.roamGoing(name, chapterName(ch));
      if (!onAdventure()) { status = t.waitScreen; return; }
      if (Date.now() - lastSwitch < 15000) return;
      schedule('go', ch, () => {
        const rr = runInfo(target);
        return roamLock === id && roamChapter(id) === ch && !midFrontier() && rr.last < rr.cur;
      });
      return;
    }
    status = t.roamHunting(name, chapterName(ch));
    // Runs here without an outdoor wild node never meet it; stop replaying until it moves
    if (roamWait === info.at.until) { status = t.roamNoNode(name); return; }
    const after = replayAt(r);
    if (r.cur <= after) { if (r.last >= 0) emptyRuns = 0; return; }
    if (!onAdventure()) { status = t.waitScreen; return; }
    const until = info.at.until;
    schedule('restart', ch, () => {
      const rr = runInfo(target);
      if (roamLock !== id || roamChapter(id) !== ch || rr.cur <= replayAt(rr)) return false;
      if (rr.last === -1 && ++emptyRuns > 5) { roamWait = until; emptyRuns = 0; status = t.roamNoNode(name); return false; }
      return true;
    });
  }

  // ---------- Catch watcher ----------
  // The game fires no catch event, so watch the save: a species counts as caught when
  // more of it shows up in the box, or it gets newly registered in the Pokédex.
  let notice = '', noticeAt = 0, toastEl = null, titleBefore = null;
  const catchBase = new Map();
  function countOf(S, id) { let n = 0; for (const mm of S.mons) if (mm && mm.id === id) n++; return n; }
  function checkCatch() {
    const S = NS?.Game?.S;
    if (!S || !Array.isArray(S.mons) || !ADV()) return;
    normQueue();
    const here = curRegion();
    const watch = new Map();
    if (!qauto) for (const id of picks) watch.set(id + ':' + here, { id, reg: here, queued: false, pick: true });
    for (const e of queue) {
      const key = e.id + ':' + e.reg;
      watch.set(key, { ...e, queued: true, pick: !!watch.get(key)?.pick });
    }
    for (const [k, w] of watch) {
      const now = { n: countOf(S, w.id), dex: regCaught(w.id, w.reg) };
      const prev = catchBase.get(k);
      catchBase.set(k, now);
      if (prev && ((now.dex && !prev.dex) || (w.reg === here && now.n > prev.n))) onCaught(w.id, w.queued, w.pick);
    }
    for (const k of [...catchBase.keys()]) if (!watch.has(k)) catchBase.delete(k);
    if (roamLock != null && roamInfo(roamLock).caught) onRoamCaught(roamLock);
  }
  function onCaught(id, isQueued, isPick) {
    let msg;
    cancelQueued();
    emptyRuns = 0;
    if (isQueued) spotCache.key = '';
    if (isPick && !qauto) {
      msg = T().got(rawName(id));
      if (auto) { auto = false; store.set('auto', false); }
    } else {
      const left = pendingQueue().length;
      msg = left ? T().qGot(rawName(id), left) : T().qGotAll(rawName(id));
    }
    announce(msg);
  }
  function announce(msg) {
    notice = msg;
    noticeAt = Date.now();
    showToast(msg);
    if (document.hidden) {
      if (titleBefore == null) titleBefore = document.title;
      document.title = '★ ' + msg;
    }
    syncControls();
    render(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && titleBefore != null) { document.title = titleBefore; titleBefore = null; }
  });
  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'cc-toast';
      toastEl.setAttribute('role', 'status');
      panel.parentElement.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('cc-show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toastEl.classList.remove('cc-show'), 8000);
  }

  // ---------- Background mode ----------
  // While the tab is hidden the game pauses its live loop and simulates the time away when you come back,
  // so nothing can replay at the right step. Before the tab hides, point the game's own chapter loop (the ↻
  // button on the map) at the chapter being hunted, and put your loops back once the catch-up has run.
  const LOOP_KEY = 'loopsBackup';
  function huntingChapter() {
    const adv = ADV();
    if (!adv || adv.paused || special(adv)) return null;
    if (roamLock != null) { const ch = roamChapter(roamLock); return ch === adv.chapter && ch !== (adv.unlocked | 0) ? ch : null; }
    if (roamReturn != null) return null;
    let ch = null;
    if (qauto) {
      if (adv.capture?.on === false) return null;
      const plan = queuePlan(); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (auto && !pausedByGuard && picks.size && chapterSpecies(adv.chapter).some((x) => x.on && picks.has(x.id))) ch = adv.chapter;
    return ch != null && ch !== (adv.unlocked | 0) ? ch : null;
  }
  function setLoops(list) {
    const A = NS.Adventure;
    for (const c of [...(ADV().loops || [])]) if (!list.includes(c)) A.toggleLoop(c);
    for (const c of list) if (!A.isLooping(c)) A.toggleLoop(c);
    try { NS.Game.save(); } catch {}
  }
  function onHide() {
    cancelQueued();
    if (!NS || !ADV() || store.get(LOOP_KEY, null)) return;
    let ch = null;
    try { ch = huntingChapter(); } catch {}
    if (ch == null) return;
    try { store.set(LOOP_KEY, [...(ADV().loops || [])]); setLoops([ch]); } catch {}
  }
  let restoring = false;
  async function restoreLoops() {
    const backup = store.get(LOOP_KEY, null);
    if (!backup || restoring || !NS || !ADV()) return;
    restoring = true;
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < 1200; i++) {   // wait for the game's catch-up to finish first
      if (document.hidden) { restoring = false; return; }
      const C = NS.CatchUp;
      if (!C || !(C.held || C.pending || C.busy)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    try { setLoops(backup); localStorage.removeItem('cc-' + LOOP_KEY); } catch {}
    restoring = false;
    tick(true);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); else restoreLoops(); });

  // ---------- Pokémon names, read from the game's own language packs ----------
  const NAME_LANG = { zh: 'zh-Hans', en: 'en' };
  const nameDict = {}, loading = {};
  function loadNames(l) {
    const key = NAME_LANG[l];
    const live = window.I18N_DATA?.[key]?.pokemon;
    if (live) {
      if (!nameDict[l]) { const d = {}; for (const k in live) d[k] = live[k][0]; nameDict[l] = d; }
      return Promise.resolve();
    }
    try {
      const c = JSON.parse(localStorage.getItem('eggq-names-' + key) || 'null');
      if (c && Object.keys(c).length > 100) { nameDict[l] = c; return Promise.resolve(); }
    } catch {}
    if (loading[l]) return loading[l];
    const srcs = [...document.scripts].map((s) => s.src);
    const boot = srcs.find((s) => /boot\.js/.test(s));
    const app = srcs.find((s) => /bundle\/app\./.test(s));
    if (!boot || !app) return Promise.resolve();   // game bundles not on the page yet; a later render tries again
    return (loading[l] = (async () => {
      const bt = await fetch(boot).then((r) => r.text());
      const file = (bt.match(new RegExp(`lang-${key.replace('-', '\\-')}\\.[0-9a-f]+\\.js`)) || [])[0];
      if (!file) return;
      const txt = await fetch(app.replace(/app\.[^/]+$/, file)).then((r) => r.text());
      const out = {};
      const st = txt.indexOf('pokemon:{');
      if (st < 0) return;
      const re = /(\d+):\["((?:[^"\\]|\\.)*)"/g;
      re.lastIndex = st;
      let mm, lastI = st;
      while ((mm = re.exec(txt))) {
        if (mm.index - lastI > 3000) break;
        try { out[mm[1]] = JSON.parse(`"${mm[2]}"`); } catch {}
        lastI = mm.index;
      }
      localStorage.setItem('eggq-names-' + key, JSON.stringify(out));
      nameDict[l] = out;
    })().catch(() => {}));
  }
  const baseId = (id) => (id >= 10000 ? Math.floor(id / 100) : id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rawName = (id) => { const d = nameDict[lang]; return (d && (d[id] || d[baseId(id)])) || `#${id}`; };
  const nameOf = (id) => esc(rawName(id));

  // ---------- Static sprites: trim transparent padding so they render larger ----------
  const sprites = new Map(), spriteJobs = new Map();
  function crop(src) {
    if (spriteJobs.has(src)) return spriteJobs.get(src);
    const job = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, w, h).data;
          let x0 = w, y0 = h, x1 = -1, y1 = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          if (x1 < 0) return resolve({ url: src, w, h });
          const o = document.createElement('canvas');
          o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
          o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
          resolve({ url: o.toDataURL(), w: o.width, h: o.height });
        } catch { resolve({ url: src, w: img.naturalWidth, h: img.naturalHeight }); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    }).then((s) => { if (s) sprites.set(src, s); return s; });
    spriteJobs.set(src, job);
    return job;
  }
  function paint(img, s) {
    if (!s) { img.style.visibility = 'hidden'; return; }
    const bw = +img.dataset.w || 30, bh = +img.dataset.h || 26;
    const k = Math.min(bw / s.w, bh / s.h);
    img.src = s.url;
    img.style.width = Math.round(s.w * k) + 'px';
    img.style.height = Math.round(s.h * k) + 'px';
  }
  function hydrate(root) {
    root.querySelectorAll('img[data-spr]').forEach((img) => {
      const src = img.dataset.spr;
      if (sprites.has(src)) paint(img, sprites.get(src));
      else crop(src).then((s) => paint(img, s));
    });
  }
  const spr = (id, w = 30, h = 26) => `<img data-spr="assets/pokemon/${id}.png" data-w="${w}" data-h="${h}" alt="">`;

  // ---------- UI ----------
  const ICON = { ball: 'assets/items/poke-ball.png' };
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:10px;border:1px solid #333a52;background:#1c2030;cursor:pointer;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.4)}
#cc-btn:hover{border-color:#f4c430}
#cc-btn:focus-visible{outline:2px solid #f4c430;outline-offset:2px}
#cc-btn>img{width:30px;height:30px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:10px;height:10px;border-radius:50%;background:#4cc96a;border:2px solid #141826}
#cc-panel{position:fixed;right:76px;bottom:76px;z-index:99999;width:356px;max-height:calc(100vh - 96px);overflow:auto;display:none;background:#141826;color:#eef1f8;border:1px solid #333a52;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.5);font:13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
#cc-panel.cc-open{display:block}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible{outline:2px solid #f4c430;outline-offset:1px}
#cc-panel .cc-head{display:flex;align-items:center;gap:6px;height:38px;padding:0 6px 0 10px;border-bottom:1px solid #333a52;cursor:move;user-select:none}
#cc-panel .cc-head>img{width:20px;height:20px}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-head button{background:none;border:0;color:#9aa3bb;font:600 12px/1 system-ui;padding:6px 5px;cursor:pointer}
#cc-panel .cc-head button.cc-sel{color:#eef1f8;box-shadow:inset 0 -2px 0 #f4c430}
#cc-panel .cc-head .cc-x{font-size:15px;margin-left:2px}
#cc-panel .cc-sec{padding:8px 10px;border-bottom:1px solid #252a3d}
#cc-panel .cc-where{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#cc-panel .cc-ch{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-stepn{font:18px/1 "Jersey 10",system-ui;color:#c3c9d8;white-space:nowrap}
#cc-panel .cc-cond{display:flex;gap:14px;margin-top:4px;font-size:12px;color:#c3c9d8}
#cc-panel .cc-label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:#9aa3bb;margin-bottom:4px}
#cc-panel .cc-acts{display:flex;gap:10px}
#cc-panel .cc-acts.cc-end{justify-content:flex-end;margin-top:6px}
#cc-panel .cc-acts button{background:none;border:0;padding:0;font-size:12px;color:#9aa3bb;cursor:pointer;text-decoration:underline;text-decoration-color:#333a52;text-underline-offset:3px}
#cc-panel .cc-acts button:hover{color:#eef1f8}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(9,1fr);gap:3px}
#cc-panel .cc-mon{position:relative;height:34px;display:flex;align-items:center;justify-content:center;border-radius:6px;background:#1c2030;border:1px solid transparent;cursor:pointer;padding:0}
#cc-panel .cc-mon:hover{border-color:#333a52}
#cc-panel .cc-mon img,#cc-panel .cc-qi img,#cc-panel .cc-sug img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got img{opacity:.45}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:3px;left:3px;width:5px;height:5px;border-radius:50%;background:#4cc96a}
#cc-panel .cc-mon.cc-tgt{border-color:#f4c430;background:rgba(244,196,48,.12)}
#cc-panel .cc-mon.cc-tgt img{opacity:1}
#cc-panel .cc-mon .cc-w{position:absolute;right:1px;bottom:0;font-size:9px;line-height:1}
#cc-panel .cc-sub{margin-top:6px;font-size:11px;color:#9aa3bb}
#cc-panel .cc-off{margin-top:6px;padding-top:6px;border-top:1px dashed #252a3d}
#cc-panel .cc-off .cc-mon{background:transparent;border-color:#252a3d}
#cc-panel .cc-route{display:grid;grid-template-columns:repeat(14,1fr);gap:2px}
#cc-panel .cc-n{position:relative;height:20px;display:grid;place-items:center;border-radius:3px;background:#1c2030;color:#5b6482;font:14px/1 "Jersey 10",system-ui}
#cc-panel .cc-n.cc-catch{background:#333a52;color:#c3c9d8}
#cc-panel .cc-n.cc-hit{background:#f4c430;color:#141826}
#cc-panel .cc-n.cc-past{opacity:.35}
#cc-panel .cc-n.cc-cur{outline:1px solid #eef1f8;outline-offset:1px}
#cc-panel .cc-n.cc-end{box-shadow:inset 0 -2px 0 #4cc96a}
#cc-panel .cc-n .cc-phi{position:absolute;top:-5px;right:-4px;width:11px;height:11px;pointer-events:none}
#cc-panel .cc-n .cc-phi.cc-phx{opacity:.4}
#cc-panel .cc-mon .cc-ph{position:absolute;left:2px;bottom:2px;width:11px;height:11px}
#cc-panel .cc-qn small img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
#cc-panel .cc-sum{margin-top:6px;font-size:12px}
#cc-panel .cc-sum b{color:#f4c430;font-weight:600}
#cc-panel .cc-run .cc-route{margin-top:8px}
#cc-panel .cc-empty{font-size:12px;color:#9aa3bb}
#cc-panel .cc-qtop{position:relative;padding:8px 10px 0}
#cc-panel .cc-search{width:100%;height:28px;padding:0 8px;background:#1c2030;border:1px solid #333a52;border-radius:6px;color:#eef1f8;font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-search:focus{outline:none;border-color:#f4c430}
#cc-panel .cc-sugs{position:absolute;left:10px;right:10px;top:38px;z-index:2;background:#1c2030;border:1px solid #333a52;border-radius:6px;box-shadow:0 8px 20px rgba(0,0,0,.5);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 8px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:hover,#cc-panel .cc-sug:focus-visible{background:#252a3d;outline:none}
#cc-panel .cc-sug .cc-sp{width:28px;display:flex;justify-content:center}
#cc-panel .cc-sug small{margin-left:auto;font-size:11px;color:#9aa3bb}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px}
#cc-panel .cc-qi{display:grid;grid-template-columns:14px 34px minmax(0,1fr) auto;align-items:center;gap:6px;min-height:38px;padding:2px 4px 2px 2px;border-radius:6px;background:#1c2030;border:1px solid transparent}
#cc-panel .cc-qi.cc-active{border-color:#f4c430}
#cc-panel .cc-qi.cc-done{opacity:.5}
#cc-panel .cc-qi.cc-dragging{opacity:.4}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px 0 #f4c430}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px 0 #f4c430}
#cc-panel .cc-grip{cursor:grab;color:#5b6482;font-size:12px;line-height:1;text-align:center;user-select:none}
#cc-panel .cc-qi .cc-sp{display:flex;justify-content:center}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small{display:block;font-size:11px;color:#9aa3bb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small.cc-ok{color:#4cc96a}
#cc-panel .cc-qn small.cc-hunt{color:#f4c430}
#cc-panel .cc-qx{background:none;border:0;color:#5b6482;cursor:pointer;padding:4px;font-size:13px}
#cc-panel .cc-qx:hover{color:#eef1f8}
#cc-panel .cc-qi.cc-ri{grid-template-columns:34px minmax(0,1fr) auto}
#cc-panel .cc-hint{margin:0 0 6px;font-size:11px;line-height:1.45;color:#9aa3bb}
#cc-panel .cc-rlock{padding:4px 9px;border:1px solid #333a52;border-radius:6px;background:#141826;color:#eef1f8;font-size:12px;cursor:pointer;white-space:nowrap}
#cc-panel .cc-rlock:hover{border-color:#f4c430}
#cc-panel .cc-rlock.cc-in{border-color:#f4c430;color:#f4c430}
#cc-panel .cc-foot{padding:8px 10px;display:flex;flex-direction:column;gap:6px}
#cc-panel .cc-line{display:flex;align-items:center;gap:8px;font-size:12px;color:#c3c9d8}
#cc-panel .cc-line>span:first-child{flex:1}
#cc-panel .cc-switch{position:relative;width:30px;height:16px;flex:none}
#cc-panel .cc-switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:999px;background:#333a52;transition:background .15s}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#9aa3bb;transition:transform .15s}
#cc-panel .cc-switch input:checked+i{background:#f4c430}
#cc-panel .cc-switch input:checked+i::after{transform:translateX(14px);background:#141826}
#cc-panel .cc-switch input:focus-visible+i{outline:2px solid #f4c430;outline-offset:2px}
#cc-panel .cc-switch input:disabled{cursor:not-allowed}
#cc-panel .cc-line.cc-dis{opacity:.45}
#cc-panel .cc-num{width:34px;height:22px;padding:0 4px;text-align:center;background:#1c2030;border:1px solid #333a52;border-radius:5px;color:#eef1f8;font:16px/1 "Jersey 10",system-ui;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{outline:none;border-color:#f4c430}
#cc-panel .cc-dim{color:#9aa3bb}
#cc-panel .cc-stat{font-size:11px;color:#9aa3bb;min-height:15px}
#cc-panel .cc-stat.cc-gold{color:#f4c430;font-weight:600}
#cc-panel [hidden]{display:none!important}
#cc-toast{position:fixed;left:50%;top:18px;z-index:100000;transform:translate(-50%,-12px);opacity:0;pointer-events:none;padding:8px 14px;border-radius:10px;background:#1c2030;border:1px solid #f4c430;color:#eef1f8;font:600 13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5);transition:opacity .2s,transform .2s}
#cc-toast.cc-show{opacity:1;transform:translate(-50%,0)}
.dexcard .cc-dexadd{margin-right:6px;padding:4px 9px;border:1px solid #333a52;border-radius:6px;background:#1c2030;color:#eef1f8;font:600 12px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
.dexcard .cc-dexadd:hover{border-color:#f4c430}
.dexcard .cc-dexadd.cc-in{border-color:#f4c430;color:#f4c430}
@media (prefers-reduced-motion:reduce){#cc-panel .cc-switch i,#cc-panel .cc-switch i::after,#cc-toast{transition:none}}
`;

  let btn, panel, body, statEl, qtop, sugEl, searchEl;
  const els = {};
  function mountUI(root) {
    if (btn) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    btn = document.createElement('button');
    btn.id = 'cc-btn';
    btn.innerHTML = `<img src="${ICON.ball}" alt="">`;
    panel = document.createElement('div');
    panel.id = 'cc-panel';
    panel.innerHTML = `<div class="cc-head"><img src="${ICON.ball}" alt="">
<button data-tab="chapter" data-t="tabChapter"></button><button data-tab="queue" data-t="tabQueue"></button><button data-tab="roam" data-t="tabRoam"></button><span class="cc-gap"></span>
<button data-l="zh">中</button><button data-l="en">EN</button><button class="cc-x" data-x aria-label="close">✕</button></div>
<div class="cc-qtop" data-for="queue"><input class="cc-search" type="search" autocomplete="off"><div class="cc-sugs" hidden></div></div>
<div class="cc-body"></div>
<div class="cc-foot">
  <label class="cc-line" data-for="chapter" data-autorow><span data-t="auto"></span><span class="cc-switch"><input type="checkbox" data-auto><i></i></span></label>
  <label class="cc-line" data-for="queue"><span data-t="qAuto"></span><span class="cc-switch"><input type="checkbox" data-qauto><i></i></span></label>
  <div class="cc-line" data-extra><span data-t="extra"></span><input class="cc-num" type="number" min="0" max="20" data-min>
  <span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></div>
  <div class="cc-stat"></div>
</div>`;
    root.append(btn, panel);
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    els.auto = panel.querySelector('[data-auto]');
    els.autoRow = panel.querySelector('[data-autorow]');
    els.qauto = panel.querySelector('[data-qauto]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.extra = panel.querySelector('[data-extra]');
    els.min.value = extraMin;
    els.max.value = extraMax;
    syncControls();

    const keepOnScreen = () => {
      if (!panel.style.left) return;
      const w = panel.offsetWidth || 356, h = panel.offsetHeight || 200;
      const x = Math.max(0, Math.min(innerWidth - w, parseFloat(panel.style.left) || 0));
      const y = Math.max(0, Math.min(innerHeight - Math.min(h, 120), parseFloat(panel.style.top) || 0));
      Object.assign(panel.style, { left: x + 'px', top: y + 'px' });
    };
    const toFront = () => { window.__pcZ = (window.__pcZ || 100000) + 1; panel.style.zIndex = window.__pcZ; };
    addEventListener('resize', keepOnScreen);
    panel.addEventListener('mousedown', toFront);
    const setOpen = (on) => { panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront(); render(true); keepOnScreen(); };
    btn.onclick = () => setOpen(!panel.classList.contains('cc-open'));
    panel.querySelector('[data-x]').onclick = () => setOpen(false);
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true); loadNames(lang).then(() => render(true));
    }));
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; store.set('tab', tab); render(true); }));

    body.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'clear') { cancelQueued(); picks.clear(); emptyRuns = 0; pausedByGuard = false; store.set('picks', []); }
        if (act.dataset.act === 'cleardone') { queue = queue.filter((e) => !isDone(e)); saveQueue(); }
        tick(true);
        return;
      }
      const rl = e.target.closest('[data-roam]');
      if (rl) { toggleRoam(+rl.dataset.roam); tick(true); return; }
      const del = e.target.closest('[data-qdel]');
      if (del) { queue.splice(+del.dataset.qdel, 1); saveQueue(); tick(true); return; }
      const mon = e.target.closest('.cc-mon[data-id]');
      if (mon) {
        const id = +mon.dataset.id;
        picks.has(id) ? picks.delete(id) : picks.add(id);
        cancelQueued(); emptyRuns = 0; pausedByGuard = false;
        store.set('picks', [...picks]);
        tick(true);
      }
    });
    wireDrag();
    wireSearch();

    els.auto.addEventListener('change', () => { auto = els.auto.checked; cancelQueued(); pausedByGuard = false; emptyRuns = 0; if (auto) notice = ''; store.set('auto', auto); syncControls(); tick(true); });
    els.qauto.addEventListener('change', () => { qauto = els.qauto.checked; cancelQueued(); emptyRuns = 0; notice = ''; store.set('qauto', qauto); syncControls(); tick(true); });
    const clampNum = (el) => Math.max(0, Math.min(20, Math.floor(+el.value || 0)));
    const onExtra = () => {
      extraMin = clampNum(els.min); extraMax = clampNum(els.max);
      store.set('extraMin', extraMin); store.set('extraMax', extraMax);
      const adv = NS && ADV();
      if (adv && Array.isArray(adv.nodes)) runExtra.delete(adv.nodes);   // re-roll the current run with the new range
      tick(true);
    };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);

    const pos = store.get('pos', null);
    if (pos) Object.assign(panel.style, { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' });
    panel.querySelector('.cc-head').addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => Object.assign(panel.style, {
        left: Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px',
        top: Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px', right: 'auto', bottom: 'auto',
      });
      const up = () => {
        removeEventListener('mousemove', move); removeEventListener('mouseup', up);
        const r2 = panel.getBoundingClientRect();
        store.set('pos', { x: r2.left, y: r2.top });
      };
      addEventListener('mousemove', move); addEventListener('mouseup', up);
      e.preventDefault();
    });
    if (store.get('open', false)) { panel.classList.add('cc-open'); requestAnimationFrame(keepOnScreen); }
    loadNames(lang);
    watchDex();
  }

  function syncControls() {
    if (!els.auto) return;
    els.auto.checked = auto;
    els.auto.disabled = qauto;
    els.autoRow.classList.toggle('cc-dis', qauto);
    els.qauto.checked = qauto;
    btn.classList.toggle('cc-on', auto || qauto || roamLock != null);
  }

  // ---------- Queue: drag to reorder ----------
  let dragging = null;
  function wireDrag() {
    body.addEventListener('dragstart', (e) => {
      const li = e.target.closest('.cc-qi');
      if (!li) return;
      dragging = +li.dataset.qi;
      li.classList.add('cc-dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(dragging)); } catch {}
    });
    body.addEventListener('dragover', (e) => {
      if (dragging == null) return;
      const li = e.target.closest('.cc-qi');
      if (!li) return;
      e.preventDefault();
      body.querySelectorAll('.cc-before,.cc-after').forEach((x) => x.classList.remove('cc-before', 'cc-after'));
      const r = li.getBoundingClientRect();
      li.classList.add(e.clientY < r.top + r.height / 2 ? 'cc-before' : 'cc-after');
    });
    body.addEventListener('drop', (e) => {
      if (dragging == null) return;
      const li = e.target.closest('.cc-qi');
      e.preventDefault();
      if (li && +li.dataset.qi !== dragging) {
        const before = li.classList.contains('cc-before');
        const moved = queue[dragging];
        const target = queue[+li.dataset.qi];
        const rest = queue.filter((_, i) => i !== dragging);
        let at = rest.indexOf(target);
        if (!before) at += 1;
        rest.splice(at, 0, moved);
        queue = rest;
        saveQueue();
      }
      endDrag();
      tick(true);
    });
    body.addEventListener('dragend', () => { endDrag(); render(true); });
  }
  function endDrag() {
    dragging = null;
    body.querySelectorAll('.cc-dragging,.cc-before,.cc-after').forEach((x) => x.classList.remove('cc-dragging', 'cc-before', 'cc-after'));
  }

  // ---------- Queue: search to add ----------
  function wireSearch() {
    const show = () => {
      const q = searchEl.value.trim().toLowerCase();
      const d = nameDict[lang];
      if (!q || !d) { sugEl.hidden = true; sugEl.innerHTML = ''; return; }
      const hits = [];
      for (const k in d) {
        const id = +k;
        if (!id || id > 9999) continue;
        if (String(d[k]).toLowerCase().includes(q) || String(id) === q) hits.push(id);
        if (hits.length >= 8) break;
      }
      sugEl.innerHTML = hits.map((id) => `<button class="cc-sug" data-add="${id}"><span class="cc-sp">${spr(id, 26, 22)}</span>${nameOf(id)}<small>${inQueue(id, curRegion()) ? T().dexIn : caughtHere(id) ? T().caught : ''}</small></button>`).join('');
      sugEl.hidden = !hits.length;
      hydrate(sugEl);
    };
    searchEl.addEventListener('input', show);
    searchEl.addEventListener('focus', show);
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { searchEl.value = ''; show(); }
      if (e.key === 'Enter') { const first = sugEl.querySelector('[data-add]'); if (first) first.click(); }
    });
    sugEl.addEventListener('mousedown', (e) => e.preventDefault());
    sugEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      addToQueue(+b.dataset.add);
      searchEl.value = '';
      show();
    });
    document.addEventListener('mousedown', (e) => { if (!qtop.contains(e.target)) sugEl.hidden = true; });
  }
  function addToQueue(id) { const reg = curRegion(); if (!inQueue(id, reg)) { queue.push({ id, reg }); saveQueue(); spotCache.key = ''; } tick(true); }
  function toggleQueue(id) {
    const reg = curRegion();
    if (inQueue(id, reg)) queue = queue.filter((e) => !(e.id === id && e.reg === reg)); else queue.push({ id, reg });
    saveQueue();
    spotCache.key = '';
    tick(true);
  }

  // ---------- Pokédex: "add to queue" button on the species card ----------
  function dexIdOf(card) {
    for (const img of card.querySelectorAll('.dc-hero img')) {
      const m = (img.getAttribute('src') || '').match(/assets\/pokemon\/(?:[\w-]+\/)*(\d+)\.(?:png|gif)/);
      if (m) return +m[1];
    }
    const n = parseInt((card.querySelector('.dc-sum b')?.textContent || '').replace(/\D/g, ''), 10);
    return n || null;
  }
  function paintDexBtn(b) {
    const inQ = !!NS && !!ADV() && inQueue(+b.dataset.id, curRegion());
    const label = inQ ? T().dexIn : T().dexAdd;
    if (b.textContent !== label) b.textContent = label;   // identical writes would retrigger the page observer
    b.classList.toggle('cc-in', inQ);
  }
  let dexRaf = 0;
  function decorateDex() {
    dexRaf = 0;
    document.querySelectorAll('.dexcard-modal:not(.pl-modal):not(.mon-modal) .dexcard').forEach((card) => {
      const sum = card.querySelector('.dc-head .dc-sum');
      const id = dexIdOf(card);
      if (!sum || !id) return;
      let b = sum.querySelector('.cc-dexadd');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'cc-dexadd';
        b.onclick = (e) => { e.stopPropagation(); toggleQueue(+b.dataset.id); paintDexBtn(b); };
        sum.insertBefore(b, sum.querySelector('.dc-x'));
      }
      if (b.dataset.id !== String(id)) b.dataset.id = id;
      paintDexBtn(b);
    });
  }
  function watchDex() {
    new MutationObserver(() => { if (!dexRaf) dexRaf = requestAnimationFrame(decorateDex); })
      .observe(document.body, { childList: true, subtree: true });
  }

  // ---------- Rendering ----------
  const monCell = (s, targets) => {
    const tgt = targets.has(s.id), got = caughtHere(s.id);
    const w = !s.on && s.when.size ? [...s.when].map((k) => cond(k).icon).join('') : '';
    const ph = s.ph ? ` · ${T().phenom} · ${T().phKinds[s.ph] || s.ph} · ${T().rare}` : '';
    const tip = `${nameOf(s.id)} · ${got ? T().caught : T().uncaught}${ph}${w ? ' · ' + [...s.when].map((k) => cond(k).name).join(' / ') : ''}${tgt ? ' · ' + T().target : ''}`;
    return `<button class="cc-mon${tgt ? ' cc-tgt' : ''}${got ? ' cc-got' : ' cc-new'}" data-id="${s.id}" title="${esc(tip)}">${spr(s.id)}${phIcon(s.ph, 'cc-ph')}${w ? `<span class="cc-w">${w}</span>` : ''}</button>`;
  };

  // What automation follows in the current chapter; with nothing running, what the open tab is about.
  // Every tab draws the same run card against these targets.
  function huntFocus() {
    const ch = ADV().chapter, mode = autoMode();
    if (roamLock != null) return { kind: 'roam', targets: new Set([roamLock]), active: true };
    if (mode === 'queue' || (!mode && tab === 'queue')) return { kind: 'queue', targets: queueTargetsIn(queuePlan(), ch), active: mode === 'queue' };
    if (!mode && tab === 'roam') {
      // Roamers staying here, plus any the game already placed on this run before it moved away
      const here = roamList().filter((x) => roamChapter(x.id) === ch).map((x) => x.id);
      const placed = (ADV().nodes || []).map((n) => n.roamer).filter((id) => id && roamFree(id));
      return { kind: 'roam', targets: new Set([...here, ...placed]), active: false };
    }
    return { kind: 'chapter', targets: picks, active: mode === 'chapter' };
  }
  function roamAwayText(id) {
    const t = T(), info = roamInfo(id);
    if (!info.regions.includes(curRegion())) return t.roamOtherReg(regionName(info.regions[0]));
    const ch = roamChapter(id);
    return ch == null ? t.roamMoving : t.roamAway(rawName(id), chapterName(ch));
  }
  // Where you are, this run's route with its targets, and where it replays
  function runCard(species, focus) {
    const t = T(), adv = ADV(), ch = adv.chapter;
    if (special(adv)) return `<div class="cc-sec cc-empty">${t.special}</div>`;
    const { kind, targets, active } = focus;
    const r = runInfo(targets);
    const roamHere = kind === 'roam' && [...targets].some((id) => roamChapter(id) === ch);
    const targetNow = r.last >= 0 || roamHere || species.some((s) => s.on && targets.has(s.id));
    let phase = null;
    try { const p = NS.DAYTIME.phase(); phase = { icon: p.icon, name: tr(p.name) }; } catch {}
    const wKey = weatherAt(r.nodes[r.cur], ch);
    let indoor = false;
    try { indoor = !!NS.DAYTIME.indoorNode(r.nodes[r.cur]); } catch {}
    const weather = wKey ? weatherInfo(wKey) : null;
    const end = active && targetNow ? replayAt(r) : -2;
    const cells = r.nodes.map((n, i) => {
      const catchable = CATCH_TYPES.has(n.type) && r.pools[i].some((e) => e.on);
      const hit = r.hits[i].length > 0;
      // A phenomenon shows from the start of the run: wild (bright icon) or an item (faded icon)
      const ph = typeof n.phenom === 'string' && n.phenom ? n.phenom : null;
      const cls = `cc-n${catchable ? ' cc-catch' : ''}${hit ? ' cc-hit' : ''}${i < r.cur ? ' cc-past' : ''}${i === r.cur ? ' cc-cur' : ''}${i === end ? ' cc-end' : ''}`;
      // A free roamer is the node's only encounter, so its label already names any hit
      const roam = n.roamer && roamFree(n.roamer) ? ` · ${t.roamHere} · ${rawName(n.roamer)}` : '';
      const tip = `${i + 1} · ${tr(n.name || '')} · ${t.types[n.type] || n.type}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam ? ' · ' + r.hits[i].map(nameOf).join(', ') : ''}${i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" title="${esc(tip)}">${i + 1}${ph ? phIcon(ph, n.type === 'wild' ? 'cc-phi' : 'cc-phi cc-phx') : ''}</span>`;
    }).join('');
    // One target: name it, so the bar reads "Suicune at step 6"
    const solo = targets.size === 1 ? [...targets][0] : null;
    const name = solo != null ? nameOf(solo) : null;
    let sum;
    if (!targets.size) sum = kind === 'queue' ? t.qNoneHere : kind === 'roam' ? t.roamNoneHere : tab === 'chapter' ? t.noPicks : t.noTargets;
    else if (!targetNow) sum = kind === 'roam' && solo != null ? esc(roamAwayText(solo)) : t.noneChapter;
    else if (r.last < 0) sum = kind === 'roam' && name ? t.roamNotRun(name) : onlyPhenom(species, targets) ? t.noPhenom : t.noneAhead;
    else if (r.last < r.cur) sum = t.noneAhead;
    else {
      const left = r.last - r.cur;
      sum = `<b>${left === 0 ? (name ? t.hereName(name) : t.lastHere) : name ? t.atName(name, r.last + 1, left) : t.last(r.last + 1, left)}</b>`;
      if (end >= r.cur) sum += `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, r.nodes.length - 1) + 1)}</span>`;
    }
    return `<div class="cc-sec cc-run"><div class="cc-where"><span class="cc-ch">${esc(chapterName(ch))}</span><span class="cc-stepn">${t.step(r.cur + 1, r.nodes.length)}</span></div>
<div class="cc-cond">${phase ? `<span>${phase.icon} ${esc(phase.name)}</span>` : ''}<span>${weather ? `${weather.icon} ${esc(weather.name)}` : indoor ? t.indoor : t.clear}</span></div>
<div class="cc-route">${cells}</div><div class="cc-sum">${sum}</div></div>`;
  }
  const speciesHere = () => { const adv = ADV(); return special(adv) ? [] : chapterSpecies(adv.chapter); };

  function chapterHTML() {
    const t = T(), species = speciesHere(), focus = huntFocus();
    const card = runCard(species, focus);
    if (special(ADV())) return card;
    const now = species.filter((s) => s.on), off = species.filter((s) => !s.on);
    return card + `<div class="cc-sec"><div class="cc-mons">${now.map((s) => monCell(s, focus.targets)).join('')}</div>
${off.length ? `<div class="cc-mons cc-off" title="${esc(t.other)}">${off.map((s) => monCell(s, focus.targets)).join('')}</div>` : ''}</div>`;
  }

  function queueHTML() {
    const t = T();
    normQueue();
    const card = runCard(speciesHere(), huntFocus());
    if (!queue.length) return card + `<div class="cc-sec cc-empty">${t.qEmpty}</div>`;
    const plan = queuePlan();
    const here = curRegion();
    const active = qauto && plan.pick ? plan.pick.id : null;
    const rows = queue.map((e, qi) => {
      const id = e.id;
      let line, cls = '', tip = `${regionName(e.reg)} · ${t.drag}`;
      if (isDone(e)) { line = '<small>✓</small>'; cls = ' cc-done'; tip = `${regionName(e.reg)} · ${t.qDone}`; }
      else if (e.reg !== here) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qOtherReg(regionName(e.reg)); }
      else {
        const spots = plan.idx.get(id) || [];
        const on = spots.filter((r) => r.on).sort((a, b) => b.pct - a.pct);
        if (id === active) { line = `<small class="cc-hunt">▶ ${phIcon(plan.pick.ph)}${esc(chapterName(plan.pick.ch))}</small>`; cls = ' cc-active'; tip = plan.pick.ph ? t.qPhenom(t.phKinds[plan.pick.ph] || plan.pick.ph, chapterName(plan.pick.ch)) : t.qActive(chapterName(plan.pick.ch)); }
        else if (on.length) { line = `<small class="cc-ok">${phIcon(on[0].ph)}${esc(chapterName(on[0].ch))}</small>`; tip = on[0].ph ? t.qPhenom(t.phKinds[on[0].ph] || on[0].ph, chapterName(on[0].ch)) : t.qNow(chapterName(on[0].ch)); }
        else if (spots.length) {
          const sp = spots[0];
          line = `<small>${phIcon(sp.ph)}${[...sp.when].map((k) => cond(k).icon).join('')} ${esc(chapterName(sp.ch))}</small>`;
          tip = t.qNeed([...sp.when].map((k) => cond(k).name).join(' / '), chapterName(sp.ch));
        } else { line = '<small>—</small>'; tip = t.qNowhere; }
      }
      return `<li class="cc-qi${cls}" draggable="true" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">⋮⋮</span><span class="cc-sp">${spr(id, 30, 28)}</span>
<span class="cc-qn"><b>${nameOf(id)}</b>${line}</span><button class="cc-qx" data-qdel="${qi}" aria-label="remove">✕</button></li>`;
    }).join('');
    const doneCount = queue.filter(isDone).length;
    return card + `<div class="cc-sec"><ol class="cc-q">${rows}</ol>${doneCount ? `<div class="cc-acts cc-end"><button data-act="cleardone">${t.qClearDone}</button></div>` : ''}</div>`;
  }

  function roamHTML() {
    const t = T(), list = roamList();
    const card = runCard(speciesHere(), huntFocus());
    if (!list.length) return card + `<div class="cc-sec cc-empty">${t.roamNone}</div>`;
    let lv = ROAM()?.MIN_LEVEL || 100;
    try { lv = NS.Roaming.level(); } catch {}
    const pct = Math.round((ROAM()?.CATCH || 0) * 100);
    const here = curRegion(), now = gameNow();
    const rows = list.map((r) => {
      const locked = roamLock === r.id;
      let line, cls = locked ? ' cc-active' : '';
      if (r.caught) { line = '✓'; cls += ' cc-done'; }
      else if (!r.regions.includes(here)) line = t.roamOtherReg(regionName(r.regions[0]));
      else if (!r.at || r.at.until <= now) line = t.roamMoving;
      else line = t.roamAt(chapterName(r.at.ch), Math.max(1, Math.ceil((r.at.until - now) / 60000)));
      const btn = r.caught ? '' : `<button class="cc-rlock${locked ? ' cc-in' : ''}" data-roam="${r.id}">${locked ? t.roamLocked : t.roamLock}</button>`;
      return `<li class="cc-qi cc-ri${cls}"><span class="cc-sp">${spr(r.id, 30, 28)}</span><span class="cc-qn"><b>${nameOf(r.id)}</b><small${locked ? ' class="cc-hunt"' : ''}>${locked ? '▶ ' : ''}${esc(line)}</small></span>${btn}</li>`;
    }).join('');
    return card + `<div class="cc-sec"><p class="cc-hint">${esc(t.roamHint(lv, pct))}</p><ol class="cc-q">${rows}</ol></div>`;
  }

  let lastHtml = '';
  function render(force) {
    if (!panel) return;
    const t = T();
    // Three tabs leave no room for a title in the header; the name lives in the icon's tooltip
    panel.querySelector('.cc-head > img').title = t.title;
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.l === lang));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.tab === tab));
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== tab; });
    if (qauto) els.autoRow.hidden = true;
    searchEl.placeholder = t.qSearch;
    els.extra.style.opacity = auto || qauto || roamLock != null ? '1' : '.5';
    const fresh = notice && Date.now() - noticeAt < 20000;
    statEl.textContent = (fresh && notice) || status || (replays ? t.restarted(replays) : '');
    statEl.classList.toggle('cc-gold', !!fresh);
    syncControls();
    if (!panel.classList.contains('cc-open') || dragging != null) return;
    if (!nameDict[lang]) loadNames(lang).then(() => { if (nameDict[lang]) render(true); });

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else html = tab === 'queue' ? queueHTML() : tab === 'roam' ? roamHTML() : chapterHTML();
    if (force || html !== lastHtml) { body.innerHTML = html; lastHtml = html; hydrate(body); }
  }

  function tick(force) {
    status = '';
    if (NS && ADV() && NS.STORY?.CHAPTERS) {
      normQueue();
      if (!document.hidden && !restoring && store.get(LOOP_KEY, null)) restoreLoops();
      if (restoring) { render(force === true); return; }
      if (document.hidden) { render(force === true); return; }   // the game is paused; onHide hands over to its own loop
      try {
        const mode = autoMode();
        if (mode === 'roam') roamTick();
        else if (mode === 'queue') queueTick();
        else if (mode === 'chapter') {
          const adv = ADV();
          const species = special(adv) ? [] : chapterSpecies(adv.chapter);
          const r = runInfo(picks);
          chapterTick({ ...r, special: special(adv), targetNow: species.some((s) => s.on && picks.has(s.id)), phOnly: onlyPhenom(species, picks) });
        }
      } catch (err) { /* keep the panel alive if the game changes shape */ }
    }
    render(force === true);
  }

  const start = () => {
    const mount = () => {
      const root = document.getElementById('app');
      if (!root) return false;
      mountUI(root);
      tick(true);
      setInterval(tick, 2000);
      setInterval(() => { if (NS) checkCatch(); }, 700);
      return true;
    };
    if (!mount()) {
      const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });
      observer.observe(document.body, { childList: true });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
});
