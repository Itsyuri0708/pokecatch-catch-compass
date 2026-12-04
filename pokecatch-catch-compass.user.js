// ==UserScript==
// @name         Catch Compass
// @name:zh-CN   按图索骥
// @namespace    seal.pokecatch.catchcompass
// @version      2.11.1
// @description  Poke'Catch: see what each chapter lets you catch right now, keep a priority queue of Pokémon to hunt (fixed encounters and legend zones included), and let it travel between chapters and regions, replay and head back to the newest chapter on its own; or replay a chapter for its item steps.
// @description:zh-CN  Poke'Catch：显示本章当前能抓的宝可梦；把想抓的宝可梦排成队列（定点和传说区域也行），按顺序自动去能抓的地图（可跨地区）、过了目标就重玩，抓完回最新地图推图；也可拿完本章道具点就重玩。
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
  const BUILD = '451b9f1a63';
  const MAIN = 'https://pokecatch-online.app/bundle/app.6cf4932077.js';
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
  // After a server tool warning the script stays off for good: no hook, no panel, no moves
  if (isOff()) { offNotice(); return; }

  // ---------- Read-only handle on the game's module table ----------
  // Forward freeze unchanged and retain the module table once. Keep the same callable
  // for this document: restoring it later would invalidate references held by the game.
  let NS = null, listening = true;
  const isNamespace = (o) => !!o && typeof o === 'object' &&
    'STORY' in o && 'Adventure' in o && 'Game' in o && 'DAYTIME' in o && 'WEATHER' in o;
  Object.freeze = new Proxy(Object.freeze, {
    apply(target, receiver, args) {
      const result = Reflect.apply(target, receiver, args);
      // The game's freeze already succeeded: nothing in this check may throw into its call
      if (listening) {
        try {
          if (isNamespace(result)) {
            NS = result;
            listening = false;
            if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS;
          }
        } catch {}
      }
      return result;
    },
  });

  // ---------- Text ----------
  const TEXT = {
    zh: {
      title: '按图索骥', tabChapter: '本章', tabQueue: '队列', tabDex: '补图鉴',
      step: (a, b) => `第 ${a}/${b} 步`, indoor: '室内', clear: '无特殊天气',
      now: '本章现在能抓', other: '换时间或天气才有', route: '本轮路线',
      clearPicks: '清空', uncaught: '未收录', pickHint: '点宝可梦设为目标，再点一次取消',
      last: (s, n) => `目标最后在第 ${s} 步，还剩 ${n} 步`, lastHere: '这一步是最后的目标',
      noneAhead: '后面没有目标了', noneChapter: '这个时间和天气下本章没有目标', noPicks: '点上面的宝可梦设为目标',
      auto: '过了目标自动重玩本章', extra: '目标之后再打', extraUnit: '步',
      willReplay: (s) => `本轮会在第 ${s} 步之后重玩`, restarted: (n) => `已自动操作 ${n} 次`,
      special: '活动、联盟、塔和传说区域里不计算',
      loading: '等游戏加载…', noHook: '没接上游戏，请刷新页面', paused: '连续几轮路线里都没有目标，已暂停自动重玩',
      gamePaused: '游戏已暂停，自动操作等待恢复',
      caught: '已收录', target: '目标', replayAt: '重玩点',
      got: (n) => `抓到了${n}！已关闭自动重玩，游戏会接着往下打`,
      gotPick: (n) => `抓到了${n}！`,
      itemAuto: '拿完道具点自动重玩本章', itemLast: (s, n) => `最后一个道具点在第 ${s} 步，还剩 ${n} 步`, itemHere: '这一步是最后一个道具点',
      itemNone: '这一轮没有道具点', itemDone: '这一轮的道具点都拿完了', itemNoRoute: '本章路线没有道具点，不会自动重玩',
      itemPaused: (n) => `连续 ${n} 轮都没有道具点，已暂停自动重玩`,
      types: { wild: '野生', static: '定点', trainer: '训练家', item: '道具', heal: '回复', gym: '道馆' },
      qAuto: '按队列自动抓', qSearch: '搜宝可梦加入队列',
      qEmpty: '在图鉴里点「加入队列」，或在上面搜索', qClearDone: '清掉已抓到的',
      qSort: '按地点排序', qSortTip: '当前地区优先，同地区、同章节的目标排在一起；只排这一次，仍可拖动调整',
      qSorted: '已按捕捉地点分组，已完成的放在末尾；仍可拖动调整',
      qLower: (n) => `进化型改抓低阶（${n}）`, qLowerTip: '把队列里能由低阶进化得到的形态换成低阶，规则同补图鉴页；已在队列的低阶不重复加入',
      qLowered: (n) => `已把 ${n} 个进化型换成低阶；进化由你自己来`,
      qDone: '已抓到', qNow: (c) => `现在能抓 · ${c}`, qActive: (c) => `正在抓 · ${c}`,
      qNeed: (w, c) => `要 ${w} · ${c}`, qNeedAt: (w, c, at) => `要 ${w} · ${c} · 预计 ${at} 起`, qNotSoon: '24 小时内条件都不满足',
      qNowhere: '已解锁的地图里抓不到', qRegionLocked: (r) => `还没到过${r}，到了以后才会去抓`, tomorrow: '明天',
      qRate: (n) => `约每 ${n} 场战斗遇到一次`,
      qHunting: (n, c) => `正在抓${n} · ${c}`, qWaitFront: (n) => `推图中，这一轮打完再去抓${n}`,
      qIdle: '队列里暂时没有能抓的，推最新章节中', qIdleNext: (n, at) => `队列里暂时没有能抓的，推最新章节中；${n}预计 ${at} 起能抓`, qAllDone: '队列都抓完了，推最新章节中',
      qCaptureOff: '游戏的自动捕捉没开，抓不到', qGot: (n, k) => `抓到了${n}！队列还剩 ${k} 只`,
      qGotAll: (n) => `抓到了${n}！队列都抓完了，回去推最新章节`, queueOn: '队列模式开着，本章的自动重玩由队列接管',
      dexAdd: '＋ 加入队列', dexAddBase: '＋ 加入低阶', dexIn: '✓ 已在队列', drag: '拖动排序',
      dexScope: '图鉴范围', dexCurrent: '当前地区图鉴', dexOpen: '已开放地区图鉴', dexFilter: '缺失类型',
      dexMissing: '全部缺失', dexLost: '曾有现缺', dexNever: '从未收录', dexHeld: '当前已拥有',
      dexSummary: (n, k, e) => `缺 ${n} 种 · ${k} 种可直接抓 · ${e} 种抓低阶进化`, dexBulk: (n) => `加入可追捕的 ${n} 种`,
      dexNote: '按游戏图鉴的当前持有判定。升级就能进化出的形态改抓低阶，由你自己进化；要道具进化的，只在野外抓不到时才改抓低阶。定点宝可梦和传说区域也能加入队列，条件满足时自动去抓；传说区域由游戏一直重打到抓到为止。赠送、化石、交换、游戏城和孵蛋等途径只列出来。加入后到队列开启自动抓；不会自动进化、孵蛋或修改保留设置。',
      dexVia: (n, how, own) => `抓${n}自己进化（${how}）${own ? `；已有${own}可先进化` : ''}`,
      dexNone: '这个范围内没有符合条件的缺失精灵', dexNoRoute: '已开放章节无普通捕捉来源；查看游戏图鉴的特殊途径',
      dexEvolve: (n) => `暂无普通捕捉来源；进化来源：${n}（手动）`,
      dexRoamDone: '游荡神兽已捕获，不能再次追捕', dexWait: '等待条件', dexAdded: (n) => `已加入 ${n} 种缺失精灵；在队列页开启自动抓`,
      dexPrev: '上一页', dexNext: '下一页', dexPage: (n, k) => `第 ${n}/${k} 页`,
      phenom: '现象', rare: '稀有', phKinds: { grass: '摇晃的草丛', dust: '尘土飞扬', shadow: '掠过的影子', ripple: '水面涟漪' },
      noPhenom: '这一轮没有能出目标的野生现象', qPhenom: (k, c) => `现象 · ${k} · ${c}`,
      tabRoam: '游荡', roamNone: '还没有解锁游荡神兽：打败对应地区的冠军后才会出现',
      roamAt: (c, m) => `${c} · 约 ${m} 分钟后换地方`, roamMoving: '正在换地方…', roamHere: '游荡',
      qRoamMoving: (n) => `${n}正在换地方，等它落脚`,
      noTargets: '还没有设目标', qNoneHere: '队列里没有这一章现在能抓的', roamNoneHere: '这一章现在没有游荡神兽',
      roamAway: (n, c) => `${n}现在在${c}`, roamNotRun: (n) => `这一轮路线上没有${n}`,
      atName: (n, s, k) => `${n}在第 ${s} 步，还剩 ${k} 步`, hereName: (n) => `${n}就在这一步`, replayAfter: (s) => `第 ${s} 步后重玩`,
      preview: '遇敌预览', previewHide: '收起', previewShow: '展开', previewKnown: '已确定', previewGuess: '预计', previewUnknown: '无法推算',
      previewNote: '按当前时间、天气、加成和遭遇编号推算；进化阶段显示条件概率。条件改变会重算，不用于自动重玩。',
      previewEmpty: '后面没有野生或定点遭遇', previewLevel: (n) => `等级 ${n}`,
      reqItem: (n, a, b) => `需要${n} ${a}/${b}`, reqFirst: (n) => `先抓到${n}`, reqCaught: (a, b) => `先收录指定的 ${b} 种（已有 ${a} 种）`, reqAfter: '先完成前面的剧情事件',
      zoneOpen: '现在能挑战', zoneForm: (n) => `本周是${n}`, zoneSealed: '先在地图上解开石壁上的铭文', zoneWait: '本周的形态已收录，下周一换',
      zoneLost: '连输 5 轮已退出；调整队伍后重新开关队列模式再试', dexZone: (z) => `传说区域 · ${z}`,
      qZoneGo: (n, z) => `去传说区域抓${n} · ${z}`, qZoneIn: (n, z) => `传说区域 · ${z} · 游戏会一直重打到抓到${n}`,
      qZoneOut: (n) => `传说区域连输 5 轮，一次都没能对${n}投球，退出`,
      qZoneRemoved: (n) => `${n}已移出队列，退出传说区域`, zoneSpent: '此形态已收录过，区域不会再次开放捕捉',
      howGift: (p) => `剧情赠送 · ${p}`, howEgg: (p) => `剧情赠蛋 · ${p}`, howFossil: (i, p) => `复活${i} · ${p}`,
      howDrop: (p, c) => `路线上找到的蛋 · ${p}${c ? ` · ${c}` : ''}`, howAfter: (b) => `获得${b}后`, howEggs: (n) => `在培育屋孵化 ${n} 个蛋`,
      howTrade: (p, n) => `交换 · ${p} · 用你的${n}换`, howCasino: (c, n) => `${c} · ${n} 代币`,
      howLays: (n) => `培育屋：${n}生的蛋`, howFamily: (n) => `培育屋：${n}一家生的蛋`, howHatch: (n, w) => `培育屋孵化${n}的蛋 · 孵化时${w}`,
      howHoney: '甜甜蜜树 · 每天换一个地方', howDaily: '每天换一个地方出现', howPlate: (p) => `在阿尔宙斯的详情页交给它${p}`,
      howBoss: '世界 Boss · 每周五', howUnique: '特殊个体，只能从活动或赠送获得', howLater: (p) => `${p} · 章节未解锁`,
      howOnce: '仅一次', howChoice: (n) => `${n} 选 1，仅一次`, howRandom: (n) => `随机 ${n} 种之一，仅一次`, howDone: '已领取或使用，不能再从此处获得',
      howStarter: (n) => `初始选择为${n}时`, howBlocked: '不符合当前初始选择', howLocked: '尚未解锁',
    },
    en: {
      title: 'Catch Compass', tabChapter: 'Chapter', tabQueue: 'Queue', tabDex: 'Dex',
      step: (a, b) => `Step ${a}/${b}`, indoor: 'Indoors', clear: 'No weather',
      now: 'Catchable here now', other: 'Needs another time or weather', route: 'This run',
      clearPicks: 'Clear', uncaught: 'Not caught', pickHint: 'Click a Pokémon to target it, click again to drop it',
      last: (s, n) => `Last target at step ${s}, ${n} to go`, lastHere: 'This is the last target step',
      noneAhead: 'No targets ahead', noneChapter: 'No targets here at this time and weather', noPicks: 'Click a Pokémon above to target it',
      auto: 'Replay the chapter after the targets', extra: 'Keep going for', extraUnit: 'more steps',
      willReplay: (s) => `This run replays after step ${s}`, restarted: (n) => `${n} automatic moves`,
      special: 'Not tracked in events, leagues, the tower or legend zones',
      loading: 'Waiting for the game…', noHook: 'Could not attach to the game. Reload the page.', paused: 'Several runs in a row had no targets, so auto replay is paused',
      gamePaused: 'Game paused; automatic moves wait until it resumes',
      caught: 'Caught', target: 'Target', replayAt: 'Replay point',
      got: (n) => `Caught ${n}! Auto replay is off, the run carries on`,
      gotPick: (n) => `Caught ${n}!`,
      itemAuto: 'Replay the chapter after its item steps', itemLast: (s, n) => `Last item step at step ${s}, ${n} to go`, itemHere: 'This is the last item step',
      itemNone: 'No item step on this run', itemDone: 'This run’s item steps are done', itemNoRoute: 'No route here has item steps, so it does not replay',
      itemPaused: (n) => `${n} runs in a row had no item step, so auto replay is paused`,
      types: { wild: 'Wild', static: 'Static', trainer: 'Trainer', item: 'Item', heal: 'Heal', gym: 'Gym' },
      qAuto: 'Hunt the queue automatically', qSearch: 'Search a Pokémon to queue',
      qEmpty: 'Use "Add to queue" in the Pokédex, or search above', qClearDone: 'Clear caught',
      qSort: 'Sort by location', qSortTip: 'Current region first, then group by region and chapter; sorts once and keeps manual reordering available',
      qSorted: 'Grouped by hunting location, with caught entries last; you can still drag to reorder',
      qLower: (n) => `Use lower forms (${n})`, qLowerTip: 'Replace queued forms you can evolve from a huntable lower form, with the same rule as the Dex tab; a lower form already queued is not added twice',
      qLowered: (n) => `${n} evolved entries now hunt their lower form; evolving is up to you`,
      qDone: 'Caught', qNow: (c) => `Catchable now · ${c}`, qActive: (c) => `Hunting · ${c}`,
      qNeed: (w, c) => `Needs ${w} · ${c}`, qNeedAt: (w, c, at) => `Needs ${w} · ${c} · from about ${at}`, qNotSoon: 'Not within the next 24 hours',
      qNowhere: 'Not in any unlocked chapter', qRegionLocked: (r) => `${r} is not open yet; hunted once you get there`, tomorrow: 'tomorrow',
      qRate: (n) => `about once every ${n} battles`,
      qHunting: (n, c) => `Hunting ${n} · ${c}`, qWaitFront: (n) => `Finishing this run first, then ${n}`,
      qIdle: 'Nothing in the queue is catchable now, pushing the newest chapter', qIdleNext: (n, at) => `Nothing in the queue is catchable now, pushing the newest chapter; ${n} from about ${at}`, qAllDone: 'Queue done, pushing the newest chapter',
      qCaptureOff: "The game's auto capture is off, so nothing gets caught", qGot: (n, k) => `Caught ${n}! ${k} left in the queue`,
      qGotAll: (n) => `Caught ${n}! Queue done, heading back to the newest chapter`, queueOn: 'Queue mode is on and handles replays',
      dexAdd: '+ Add to queue', dexAddBase: '+ Queue lower form', dexIn: '✓ In queue', drag: 'Drag to reorder',
      dexScope: 'Dex scope', dexCurrent: 'Current region dex', dexOpen: 'Opened regions dex', dexFilter: 'Missing status',
      dexMissing: 'All missing', dexLost: 'No longer owned', dexNever: 'Never registered', dexHeld: 'Owned now',
      dexSummary: (n, k, e) => `${n} missing · ${k} catchable directly · ${e} via lower forms`, dexBulk: (n) => `Queue ${n} huntable species`,
      dexNote: 'Uses the game’s current-ownership Pokédex. Forms reached by levelling up are replaced by their lower form for you to evolve; item evolutions only when the form has no wild source. Fixed encounters and legend zones can be queued too and are hunted once their conditions hold; the game repeats a legend zone until the catch. Gifts, fossils, trades, Game Corner prizes and breeding are listed only. Enable hunting on the Queue tab after adding. No automatic evolution, breeding or keep-setting changes.',
      dexVia: (n, how, own) => `Catch ${n} and evolve it (${how})${own ? `; you already own ${own}` : ''}`,
      dexNone: 'No matching missing Pokémon in this scope', dexNoRoute: 'No regular source in opened chapters; check the game Pokédex for special methods',
      dexEvolve: (n) => `No regular source; evolves from ${n} (manual)`,
      dexRoamDone: 'Roamer already caught; cannot hunt it again', dexWait: 'Waiting for conditions', dexAdded: (n) => `${n} missing species queued; enable hunting on the Queue tab`,
      dexPrev: 'Previous', dexNext: 'Next', dexPage: (n, k) => `Page ${n}/${k}`,
      phenom: 'Phenomenon', rare: 'Rare', phKinds: { grass: 'Rustling grass', dust: 'Dust cloud', shadow: 'Passing shadow', ripple: 'Rippling water' },
      noPhenom: 'No wild phenomenon in this run can give a target', qPhenom: (k, c) => `Phenomenon · ${k} · ${c}`,
      tabRoam: 'Roamers', roamNone: 'No roaming legendaries yet: they appear after you beat that region’s Champion',
      roamAt: (c, m) => `${c} · moves in about ${m} min`, roamMoving: 'Moving…', roamHere: 'Roaming',
      qRoamMoving: (n) => `${n} is moving; waiting for it to land`,
      noTargets: 'No targets yet', qNoneHere: 'Nothing in the queue is catchable in this chapter now', roamNoneHere: 'No roaming legendary in this chapter now',
      roamAway: (n, c) => `${n} is in ${c} now`, roamNotRun: (n) => `${n} is not on this run`,
      atName: (n, s, k) => `${n} at step ${s}, ${k} to go`, hereName: (n) => `${n} is at this step`, replayAfter: (s) => `replays after step ${s}`,
      preview: 'Encounter preview', previewHide: 'Hide', previewShow: 'Show', previewKnown: 'Known', previewGuess: 'Expected', previewUnknown: 'Unavailable',
      previewNote: 'Uses current time, weather, boosts and encounter numbers. Evolution odds are conditional. Recalculates as conditions change; never drives replays.',
      previewEmpty: 'No wild or static encounters ahead', previewLevel: (n) => `Lv. ${n}`,
      reqItem: (n, a, b) => `Needs ${n} ${a}/${b}`, reqFirst: (n) => `Catch ${n} first`, reqCaught: (a, b) => `Register the ${b} listed species first (${a} so far)`, reqAfter: 'Finish the story event before it first',
      zoneOpen: 'Open now', zoneForm: (n) => `${n} this week`, zoneSealed: 'Solve the wall inscription on the map first', zoneWait: 'This week’s form is registered; the next comes on Monday',
      zoneLost: 'Left after losing five runs in a row; adjust your team, then switch queue hunting off and on', dexZone: (z) => `Legend zone · ${z}`,
      qZoneGo: (n, z) => `Heading to the legend zone for ${n} · ${z}`, qZoneIn: (n, z) => `Legend zone · ${z} · the game repeats it until ${n} is caught`,
      qZoneOut: (n) => `Lost five legend zone runs in a row without a throw at ${n}; leaving`,
      qZoneRemoved: (n) => `${n} was removed from the queue; leaving the legend zone`, zoneSpent: 'This form was already registered; the zone cannot offer it again',
      howGift: (p) => `Story gift · ${p}`, howEgg: (p) => `Story egg · ${p}`, howFossil: (i, p) => `Revive the ${i} · ${p}`,
      howDrop: (p, c) => `Egg found on a route · ${p}${c ? ` · ${c}` : ''}`, howAfter: (b) => `after ${b}`, howEggs: (n) => `hatch ${n} eggs at the daycare`,
      howTrade: (p, n) => `Trade · ${p} · for your ${n}`, howCasino: (c, n) => `${c} · ${n} coins`,
      howLays: (n) => `Daycare: an egg laid by ${n}`, howFamily: (n) => `Daycare: an egg from the ${n} family`, howHatch: (n, w) => `Hatch a ${n} egg at the daycare · in ${w}`,
      howHoney: 'Honey trees · a different place each day', howDaily: 'Appears in a different place each day', howPlate: (p) => `Give an Arceus the ${p} from its page`,
      howBoss: 'World boss · every Friday', howUnique: 'Unique Pokémon from events or gifts only', howLater: (p) => `${p} · chapter not unlocked yet`,
      howOnce: 'Once only', howChoice: (n) => `Choose one of ${n}, once only`, howRandom: (n) => `One of ${n} at random, once only`, howDone: 'Already claimed or used; no repeat from this source',
      howStarter: (n) => `With ${n} as your starter`, howBlocked: 'Not for your current starter', howLocked: 'Not unlocked yet',
    },
  };

  // ---------- Settings ----------
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('cc-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('cc-' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del: (k) => { try { localStorage.removeItem('cc-' + k); } catch {} },
  };
  // Stored values reach timers and markup: anything malformed falls back to the default
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const clampExtra = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : d; };
  const idList = (v) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  const queueList = (v) => (Array.isArray(v) ? v.flatMap((e) => (e && typeof e === 'object'
    ? (Number.isInteger(+e.id) && +e.id > 0 && typeof e.reg === 'string' ? [{ id: +e.id, reg: e.reg }] : [])
    : (Number.isInteger(+e) && +e > 0 ? [+e] : []))) : []);
  const gameLang = (() => { try { return localStorage.getItem('pokecatch.lang'); } catch { return null; } })();
  const defaultLang = /^zh/.test(gameLang || navigator.language) ? 'zh' : 'en';
  let lang = oneOf(store.get('lang', defaultLang), ['zh', 'en'], defaultLang);
  let tab = oneOf(store.get('tab', 'chapter'), ['chapter', 'queue', 'roam', 'dex'], 'chapter');
  let picks = new Set(idList(store.get('picks', [])));
  let queue = queueList(store.get('queue', []));
  // Target and item replays are exclusive switches; a saved pair keeps the item one
  let itemAuto = store.get('itemAuto', false) === true;
  let auto = store.get('auto', false) === true && !itemAuto;
  let qauto = store.get('qauto', false) === true;
  let extraMin = clampExtra(store.get('extraMin', 0), 0);
  let extraMax = clampExtra(store.get('extraMax', 2), 2);
  let previewOpen = store.get('previewOpen', true) !== false;
  let dexScope = 'current', dexFilter = 'all', dexPage = 0;
  // Up to v2.5.2 a roaming legendary had its own lock; normQueue turns a saved one into a queue entry
  let legacyRoamLock = store.get('roamLock', null);
  const T = () => TEXT[lang];
  const saveQueue = () => { cancelQueued(); emptyRuns = 0; queueEmpty = null; store.set('queue', queue); };

  // ---------- Game helpers ----------
  const tr = (s) => { try { return NS._t ? NS._t(s) : s; } catch { return s; } };
  const CATCH_TYPES = new Set(['wild', 'static']);
  const ADV = () => NS?.Game?.S?.adv;
  const ownsGameLock = () => { try { return NS?.TabLock?.mine() === true; } catch { return false; } };
  const special = (adv) => !!(adv.event || adv.zone || adv.league || adv.tower);
  const onAdventure = () => NS.App?.current === 'adventure';
  const inDex = (id) => { try { return !!NS.Game.inDex(id); } catch { return false; } };
  // The live Pokédex requires current ownership; regional capture records are historical and survive evolution.
  const regionOfCh = (ch) => { try { return NS.STORY.regionOf(ch)?.key || null; } catch { return null; } };
  const curRegion = () => regionOfCh(ADV().chapter);
  const regionName = (reg) => tr(NS.STORY.REGIONS?.find((r) => r.key === reg)?.name || reg || '');
  // A region you can enter from the game's map: its first chapter unlocked and the region opened
  const regionOpen = (reg) => { if (reg === curRegion()) return true; try { return !!NS.STORY.regionUnlocked(reg, ADV()); } catch { return false; } };
  function frontierChapter() {
    let ch = Math.min(ADV().unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    while (ch > 0 && !regionOpen(regionOfCh(ch))) ch--;
    return ch;
  }
  const regCaught = (id, reg) => { try { return !!NS.Game.S.dex?.[id]?.regs?.[reg]; } catch { return false; } };
  const caughtHere = (id) => inDex(id);
  const chapterName = (ch) => tr(NS.STORY.CHAPTERS[ch]?.name || '');
  // A chapter's name, with its region when that is not the one you are in
  const placeName = (ch) => { const reg = regionOfCh(ch); return reg && reg !== curRegion() ? `${regionName(reg)} · ${chapterName(ch)}` : chapterName(ch); };
  const itemName = (k) => NS.ITEM_NAMES?.[k] || k;

  function poolOfNode(node, ch) {
    if (!node) return [];
    // A spirit battle ends in a gift, not a catch
    if (node.type === 'static') return node.id && !node.spirit ? [{ id: node.id, on: true }] : [];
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
  // Conditions a whole route step needs: day or night routes, and the cave room open only at low tide.
  // The game leaves such a step out of the runs it builds at other times.
  function stepNeeds(step) {
    const out = [];
    if (step.day || step.night) out.push(step.night ? 'night' : 'day');
    if (step.tide === 'low' || step.tide === 'high') out.push('tide-' + step.tide);
    return out;
  }
  const stepWhen = (step) => stepNeeds(step).filter((k) => !condAt(k));
  // Route steps that can hold an item step in a run built now. The game rolls one for each route marked with
  // items, at ITEM_EVENT_CHANCE per run; League chapters line up only trainers.
  function itemRoutes(ch) {
    const chapter = NS.STORY.CHAPTERS[ch];
    if (!chapter || chapter.league) return [];
    return (chapter.steps || []).filter((s) => s.kind === 'route' && s.item && !stepWhen(s).length);
  }
  // Each entry keeps what its step needs (need: all of it) and its own conditions (any: one is enough;
  // null when it is off for a reason the clock does not change), for the forecast
  function stepPool(ch, steps, i) {
    try {
      const pool = NS.Adventure.zonePool({ ...steps[i], lv: NS.STORY.routeBand(ch, i, steps.length) }, ch, true, null, true) || [];
      const need = stepNeeds(steps[i]), when = need.filter((k) => !condAt(k));
      return pool.map((e) => {
        const any = e.when?.length ? e.when : e.on ? [] : null;
        return when.length ? { ...e, on: false, when: [...new Set([...when, ...(e.when || [])])], need, any } : { ...e, need, any };
      });
    } catch { return []; }
  }
  // A fixed encounter on a chapter's path (Snorlax, Rotom and its appliance forms, Spiritomb, Axew…). A run built now
  // holds it when all of the game's checks pass: no catch through it yet (once), the unlock it waits for, the items it
  // costs (spent only on a catch), the species it wants registered first, the time of day, its weather and a chance per
  // run. Like the game's Pokédex, a spirit battle (it ends in a gift) and a shiny one-off are not sources.
  // need/any are clock conditions as for route steps; req lists what the clock does not change.
  function staticSource(ch, step) {
    const adv = ADV(), dex = NS.Game.S.dex || {};
    if (step?.kind !== 'static' || step.spirit || step.shiny || !Number.isInteger(step.id) || step.id <= 0 || (step.once && adv.gifts?.[step.once])) return null;
    const req = [];
    if (step.after && !adv.gifts?.[step.after]) req.push({ after: step.after });
    if (step.needs) {
      const need = +step.needN || 1;
      let have = 0;
      try { have = +NS.Game.withWallet(NS.Game.groupOf(regionOfCh(ch)), () => NS.Game.itemCount(step.needs)) || 0; } catch {}
      if (have < need) req.push({ item: step.needs, have, need });
    }
    if (Array.isArray(step.caught)) {
      const have = step.caught.filter((id) => dex[id]).length;
      if (have < step.caught.length) req.push({ caught: step.caught, have, need: step.caught.length });
    }
    const need = step.night ? ['night'] : step.day ? ['day'] : [], any = Array.isArray(step.skies) ? step.skies : [];
    const when = need.filter((k) => !condAt(k));
    if (any.length && !any.includes(staticWeather(ch, step))) when.push(...any);
    const chance = +step.chance > 0 && +step.chance < 1 ? +step.chance : 1;
    return { id: step.id, on: !req.length && !when.length, when, need, any, req, chance };
  }
  // The weather the game checks it against: the encounter's own climate in its chapter
  function staticWeather(ch, step) {
    try { return NS.WEATHER.current({ name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: step.indoor, climate: step.climate, habitat: step.habitat, loot: step.loot, ch }); } catch { return null; }
  }
  // The game checks these conditions when building a run, not when fighting its already placed encounters.
  // Keep this separate from the minute-cached generation sources: passing a node or replacing the run expires it.
  function runStatics(ch) {
    const adv = ADV(), out = [];
    if (special(adv) || adv.chapter !== ch) return out;
    let upto = 0;
    for (let i = adv.node | 0; i < (adv.nodes?.length || 0); i++) {
      const node = adv.nodes[i];
      if (CATCH_TYPES.has(node?.type) || node?.type === 'trainer' || node?.type === 'gym') upto++;
      if (node?.type === 'static' && !node.spirit && !node.shiny && Number.isInteger(node.id) && node.id > 0) out.push({ node, upto });
    }
    return out;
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
      // While the step itself is out, its weather extras wait for their weather too
      const now = blocked.length ? null : weatherAt(step, ch);
      for (const id of phenomSpecies(kind, step.phenom, now).keys()) add(id);
      for (const [w, pool] of Object.entries(step.phenom || {})) {
        if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0) add(+id, w);
      }
    });
    // Fixed encounters whose unlocks, items and catches are done; chance marks one a run holds only sometimes
    for (const step of NS.STORY.CHAPTERS[ch]?.steps || []) {
      const st = staticSource(ch, step);
      if (!st || st.req.length) continue;
      let m = out.get(st.id);
      if (!m) out.set(st.id, (m = { id: st.id, on: false, when: new Set(), st: true, chance: st.chance }));
      if (st.on) { m.on = true; m.ph = undefined; } else st.when.forEach((w) => m.when.add(w));
    }
    for (const { node } of runStatics(ch)) {
      const m = out.get(node.id) || { id: node.id, when: new Set(), st: true };
      m.on = true; m.ph = undefined; m.chance = 1;
      out.set(node.id, m);
    }
    return [...out.values()];
  }

  // Battles a run of this chapter has played by the end of each route step: its wild Pokémon and trainers, and one
  // for each trainer or gym step before it. A step the game leaves out now adds none. A fixed encounter, which a run
  // does not always hold, counts as one more battle for itself only.
  function battlesBy(ch) {
    const by = new Map();
    let n = 0;
    for (const s of NS.STORY.CHAPTERS[ch]?.steps || []) {
      if (s.kind === 'route') { if (!stepWhen(s).length) n += (+s.wild || 0) + (+s.trainers || 0); by.set(s, n); }
      else if (s.kind === 'trainer' || s.kind === 'gym') n++;
      else if (s.kind === 'static') by.set(s, n + 1);
    }
    return { by, total: n };
  }
  // Where each species can be caught in the unlocked chapters of one region, cached per minute: route steps, phenomena
  // and fixed encounters. A spot that is on keeps how often a run meets it (exp, expected encounters) and the battles
  // played by its last step (upto); one that is off keeps each step's conditions (occ) for the forecast, or what a fixed
  // encounter still waits for (req). st marks a spot only a fixed encounter gives, with its chance per run.
  let spotCache = { stamp: '', maps: new Map() };
  function sourceIndex(reg) {
    const adv = ADV();
    const unlocked = adv.unlocked | 0;
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [unlocked, adv.chapter, phase, Math.floor(Date.now() / 60000)].join('|');
    if (spotCache.stamp !== stamp) spotCache = { stamp, maps: new Map() };
    if (spotCache.maps.has(reg)) return spotCache.maps.get(reg);
    const map = new Map();
    const CH = NS.STORY.CHAPTERS;
    for (let ch = 0; ch <= unlocked && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      const { by } = battlesBy(ch);
      const spotOf = (id, ph) => {
        const list = map.get(id) || [];
        let r = list.find((x) => x.ch === ch);
        if (!r) { r = { ch, on: false, exp: 0, upto: 0, when: new Set(), occ: [], ph }; list.push(r); map.set(id, list); }
        return r;
      };
      steps.forEach((step, i) => {
        if (step.wild === 0) return;
        for (const e of stepPool(ch, steps, i)) {
          const r = spotOf(e.id);
          if (e.on) { r.on = true; r.exp += (+step.wild || 0) * (+e.pct || 0); r.upto = Math.max(r.upto, by.get(step) || 0); }
          else { (e.when || []).forEach((w) => r.when.add(w)); r.occ.push({ step, need: e.need, any: e.any }); }
        }
      });
      // Phenomenon-only spots, used where no regular encounter gives the species
      steps.forEach((step) => {
        const kind = phenomKind(step, ch);
        if (!kind) return;
        const need = stepNeeds(step), blocked = need.filter((k) => !condAt(k));
        const add = (id, share, w) => {
          const known = map.get(id)?.find((x) => x.ch === ch);
          if (known && known.on && !known.ph) return;
          const r = known || spotOf(id, kind);
          if (w || blocked.length) {
            if (!r.on) { blocked.forEach((k) => r.when.add(k)); if (w) r.when.add(w); r.occ.push({ step, need, any: w ? [w] : [] }); }
            return;
          }
          r.on = true; r.ph = kind;
          r.exp += phenomRun() * share;   // a rough share of one run, far below any regular spot
          r.upto = Math.max(r.upto, by.get(step) || 0);
        };
        const now = blocked.length ? null : weatherAt(step, ch);
        for (const [id, share] of phenomSpecies(kind, step.phenom, now)) add(id, share);
        for (const [w, pool] of Object.entries(step.phenom || {})) {
          if (w !== now) for (const [id, n] of Object.entries(pool || {})) if (n > 0 && /^\d+$/.test(id)) add(+id, 0, w);
        }
      });
      // Fixed encounters: one a run while their conditions hold, or the chance of one
      for (const step of CH[ch].steps || []) {
        const st = staticSource(ch, step);
        if (!st) continue;
        const known = map.get(st.id)?.find((x) => x.ch === ch);
        const r = known || Object.assign(spotOf(st.id), { st: step, chance: st.chance });
        if (st.on) { r.on = true; r.ph = undefined; r.exp += st.chance; r.upto = Math.max(r.upto, by.get(step) || 0); }
        else if (st.req.length) r.req = st.req;
        else { st.when.forEach((w) => r.when.add(w)); r.occ.push({ step, need: st.need, any: st.any }); }
      }
    }
    spotCache.maps.set(reg, map);
    return map;
  }
  function spotIndex(reg) {
    const base = sourceIndex(reg), ch = ADV().chapter;
    if (regionOfCh(ch) !== reg) return base;
    const placed = runStatics(ch);
    if (!placed.length) return base;
    const map = new Map(base);
    for (const { node, upto } of placed) {
      const spots = map.get(node.id) || [], known = spots.find((s) => s.ch === ch);
      const live = { ...known, ch, on: true, exp: Math.max(1, known?.exp || 0), upto, when: new Set(), occ: [], st: node, chance: 1, ph: undefined, req: undefined };
      map.set(node.id, known ? spots.map((s) => s === known ? live : s) : [...spots, live]);
    }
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
  // Only the game's own phenomenon kinds become an icon path
  const phIcon = (k, cls = 'cc-phq') => (k && Object.hasOwn(PHENOM()?.KINDS || {}, k) ? `<img class="${cls}" src="${PH_ICON(k)}" alt="">` : '');
  // True when the targets catchable here right now only come from phenomena
  const onlyPhenom = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length > 0 && hit.every((s) => s.ph); };
  // A run holds the targets catchable here now only by chance when all of them are such fixed encounters: the best chance
  const pickChance = (species, targets) => { const hit = species.filter((s) => s.on && targets.has(s.id)); return hit.length && hit.every((s) => s.chance < 1) ? Math.max(...hit.map((s) => s.chance)) : 1; };

  // ---------- Read-only encounter forecast (game v0.5.21) ----------
  // zonePool sorts and merges entries for display. A roll needs the original order and level ranges.
  // Never call nextWild, random, simulate, step or a save-mutating initialization method here.
  const previewInRegion = (id, ch) => (NS.FORMS?.baseOf(id) ?? id) <= (NS.STORY.regionOf(ch)?.dex?.[1] ?? 151);
  const previewInNode = (id, node) => !node.dex || (id >= node.dex[0] && id <= node.dex[1]);
  function previewChain(id, level, ch, item = false, limit = 3) {
    const chain = [id];
    while (chain.length < limit) {
      const evo = (NS.EVOLUTIONS[id] || []).find((e) => previewInRegion(e.to, ch) &&
        (e.level ? e.level <= level : item && level >= NS.CONFIG.TRAINER_ITEM_EVO_LEVEL));
      if (!evo) break;
      id = evo.to; chain.push(id);
    }
    return chain;
  }
  function previewStages(id, level, ch, boosted = true) {
    const chain = previewChain(id, level, ch), odds = NS.CONFIG.STAGE_ODDS;
    const entries = chain.map((id, i) => ({ id, p: odds[i] * (boosted ? previewBoost(id) : 1) }));
    const total = entries.reduce((n, e) => n + e.p, 0);
    return entries.map((e) => ({ id: e.id, p: e.p / total }));
  }
  function previewBoost(id) {
    const game = NS.Game;
    return (game.tierOf(id).key === 'rare' ? game.buffMult('rare') : 1) * (game.caughtHere(id) ? 1 : game.buffMult('dex'));
  }
  function previewBoostPool(pool, ch) {
    if (NS.Game.buffMult('rare') <= 1 && NS.Game.buffMult('dex') <= 1) return pool;
    return pool.map((e) => ({ ...e, w: e.w * previewStages(e.id, e.max, ch, false)
      .reduce((n, s) => n + s.p * previewBoost(s.id), 0) }));
  }
  function previewAreas(areas, ch, lv) {
    const pool = [], game = NS.Game, story = NS.STORY;
    for (const area of areas || []) {
      const entries = NS.ENCOUNTERS[area] || [], allStatic = entries.every((e) => /static/.test(e[4]));
      for (const [id, low, high, weight, method, when] of entries) {
        if ((/gift|static|npc-trade|pokeflute|squirt-bottle|roaming|honey-tree|pokemon-ranger|feebas-tile/.test(method) &&
          !/walk|surf|rod/.test(method) && !(allStatic && /static/.test(method))) || high >= 100) continue;
        let w = NS.DAYTIME ? NS.DAYTIME.weight(id, weight, when, area) : weight, max = high;
        if (!w) continue;
        if (/rod/.test(method) && !/walk|surf/.test(method)) { w *= .15; max = Math.min(max, low + 10); }
        else if (/surf/.test(method) && !/walk/.test(method)) w *= .5;
        else if (/headbutt|rock-smash/.test(method) && !/walk/.test(method)) w *= .25;
        if (!game.isLegend(id) && !game.DEX[id]?.baby) pool.push({ id, min: lv ? lv[0] : story.levelAt(ch, low), max: lv ? lv[1] : story.levelAt(ch, max), w });
      }
    }
    const rare = (areas || []).flatMap((a) => story.RARE_WILD[a] || []);
    if (pool.length && rare.length) {
      const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
      for (const value of rare) {
        const e = typeof value === 'number' ? { id: value } : value;
        const id = lv ? previewChain(e.id, (lv[0] + lv[1]) / 2, ch, false, Infinity).at(-1) : e.id;
        const share = e.final != null && id !== e.id && !(NS.EVOLUTIONS[id] || []).length ? e.final : e.share ?? story.RARE_SHARE;
        pool.push({ id, min, max, w: total * share });
      }
    }
    const ids = new Set(pool.map((e) => e.id)), extra = [];
    for (const e of pool) {
      let id = e.id;
      while (game.PREVO[id] && !game.DEX[game.PREVO[id].from]?.baby) id = game.PREVO[id].from;
      if (id !== e.id && !ids.has(id) && !game.isLegend(id)) { ids.add(id); e.w /= 2; extra.push({ ...e, id }); }
    }
    return pool.concat(extra);
  }
  const previewExplicit = (node) => node.pool || (node.species && node.lv ? node.species.filter((id) => !NS.Game.DEX[id]?.baby)
    .map((id) => ({ id, min: node.lv[0], max: node.lv[1], w: 1 })) : null);
  function previewConditions(node) {
    const out = new Set(), day = NS.DAYTIME;
    if (!day || day.indoorNode(node)) return out;
    const phase = day.phase().key;
    out.add(phase === 'morning' ? 'day' : phase);
    const weather = NS.WEATHER?.current(node.special ? { ...node, bg: 'prairie', climate: null } : node);
    if (weather) out.add(weather);
    if (day.season) out.add(day.season().key);
    return out;
  }
  function previewConditional(pool, node, ch) {
    if (!NS.WEATHER || !pool.length) return pool;
    pool = pool.map((e) => ({ ...e, w: e.w * NS.WEATHER.encounterMult(node, e.id) }));
    if (!node.bg) return pool;
    const cfg = NS.CONFIG.CONDITIONAL_WILD, story = NS.STORY, game = NS.Game;
    const indoor = NS.DAYTIME.indoorNode(node), conditions = new Set([NS.DAYTIME.phase().key, NS.WEATHER.current(node)]);
    const dexMax = node.dex?.[1] ?? story.regionOf(ch)?.dex?.[1] ?? 151, seen = new Set();
    for (let c = Math.max(0, story.firstChapterOf(story.regionOf(ch)?.key || 'kanto')); c <= ch; c++) {
      for (const step of story.CHAPTERS[c]?.steps || []) for (const e of previewExplicit(step) || (step.areas ? previewAreas(step.areas, c, step.lv) : [])) seen.add(e.id);
    }
    const total = pool.reduce((n, e) => n + e.w, 0), min = Math.min(...pool.map((e) => e.min)), max = Math.max(...pool.map((e) => e.max));
    for (const rule of cfg.RULES) {
      if (rule.area || rule.place ? !(rule.area ? (node.areas || []).includes(rule.area) : node.name === rule.place) : indoor || rule.bg && rule.bg !== node.bg) continue;
      const on = rule.when.every((k) => conditions.has(k));
      if (on && rule.drop) pool = pool.map((e) => rule.drop.includes(e.id) ? { ...e, w: e.w * cfg.DROP } : e);
      for (const [base, share] of rule.add || []) {
        const id = rule.evolve ? previewChain(base, (min + max) / 2, ch, false, Infinity).at(-1) : base;
        if (id <= dexMax && !game.isLegend(id) && !game.DEX[id]?.baby && (rule.only || seen.has(id))) pool.push({ id, min, max, w: total * share * (on ? 1 : cfg.OFF) });
      }
    }
    return pool;
  }
  function previewPool(node, ch) {
    const key = NS.Adventure.habitatKey(node);
    // Habitat entries are unique numeric object keys: zonePool preserves their weights/ranges but sorts by probability.
    // All game habitats have eligible base entries on this verified build; restore numeric-key order for the draw.
    if (NS.HABITATS?.[key]) {
      const pool = NS.Adventure.zonePool(node, ch, false, null, false, false).filter((e) => e.on && e.w > 0).sort((a, b) => a.id - b.id);
      if (pool.length) return pool.filter((e) => previewInNode(e.id, node));
    }
    let pool;
    if (node.special && node.pool) {
      const conditions = previewConditions(node);
      pool = node.pool.filter((e) => !e.when || e.when.some((k) => conditions.has(k)));
    }
    if (!pool?.length) {
      const explicit = previewExplicit(node), areas = explicit ? null : previewAreas(node.areas, ch, node.lv);
      pool = explicit || areas.length ? previewConditional(explicit || areas, node, ch)
        : previewAreas(NS.STORY.CHAPTERS[ch].steps.flatMap((s) => s.areas || []), ch, NS.STORY.bandOf(ch));
    }
    return pool.filter((e) => previewInNode(e.id, node));
  }
  function previewDraw(pool, roll) {
    if (!pool.length) throw new Error('No encounter pool');
    let value = roll() * pool.reduce((n, e) => n + e.w, 0);
    for (const e of pool) if ((value -= e.w) <= 0) return { id: e.id, level: e.min + Math.floor(roll() * (e.max - e.min + 1)) };
    return { id: pool[0].id, level: pool[0].min };
  }
  function previewWild(node, ch, number) {
    const game = NS.Game, story = NS.STORY;
    let slot = 0;
    const roll = () => game.fixedRoll('wildsp', number, slot++);
    let encounter, local = false;
    if (node.phenom) {
      const pool = previewPool(node, ch), level = previewDraw(pool, roll).level;
      const weather = node.phenomW && NS.WEATHER?.current(node);
      const choices = [...Object.entries(NS.CONFIG.PHENOMENA.KINDS[node.phenom].pool), ...Object.entries(weather && node.phenomW[weather] || {})];
      let value = roll() * choices.reduce((n, [, w]) => n + w, 0), kind = choices[0][0];
      for (const [k, w] of choices) if ((value -= w) <= 0) { kind = k; break; }
      if (kind === 'local') { encounter = previewDraw(previewBoostPool(pool, ch), roll); local = true; }
      else if (kind === 'evolved') {
        const ids = pool.map((e) => (NS.EVOLUTIONS[e.id] || []).find((v) => previewInRegion(v.to, ch) && !game.isLegend(v.to))?.to).filter(Boolean);
        encounter = ids.length ? { id: ids[Math.floor(roll() * ids.length)], level: Math.min(NS.CONFIG.MAX_LEVEL, level + (NS.CONFIG.WILD_EVOLVED_LEVELS || 0)) }
          : { id: +choices[0][0], level };
      } else encounter = { id: +kind, level };
    } else {
      const myth = story.regionOf(ch).mythical;
      encounter = myth && !node.event && !node.way && roll() < story.MEW_CHANCE
        ? { id: myth.id, level: story.levelAt(ch, myth.level), myth: true }
        : previewDraw(previewBoostPool(previewPool(node, ch), ch), roll);
    }
    let entries = [{ id: encounter.id, p: 1 }];
    if (node.way) entries[0].id = previewChain(encounter.id, encounter.level, node.dexCh ?? ch, true, Infinity).at(-1);
    else if (!node.event && (!node.phenom || local)) entries = previewStages(encounter.id, encounter.level, ch);
    const merged = new Map();
    for (const e of entries) {
      let id = e.id;
      while (!previewInNode(id, node) && game.PREVO[id]) id = game.PREVO[id].from;
      merged.set(id, (merged.get(id) || 0) + e.p);
    }
    const cap = !encounter.myth && !node.event ? game.capFor({ reg: story.regionOf(ch)?.key }) : 0;
    const level = cap > 0 ? Math.min(encounter.level, cap) : encounter.level;
    return { kind: 'guess', level, entries: [...merged].map(([id, p]) => ({ id, p })) };
  }
  function encounterPreview() {
    const adv = ADV();
    if (!adv || special(adv)) return [];
    const state = NS.Game.S, nodes = adv.nodes || [], rows = [];
    let number = Number.isFinite(state.wildN) ? state.wildN : Math.max(0, Math.floor(+state.stats?.battles || 0));
    for (let i = Math.max(0, adv.node | 0); i < nodes.length; i++) {
      const node = nodes[i];
      if (!CATCH_TYPES.has(node.type)) continue;
      let result;
      const enemy = i === adv.node && adv.battle?.enemies?.[0];
      if (enemy) result = { kind: 'known', level: enemy.level, entries: [{ id: enemy.id, p: 1 }] };
      else if (node.type === 'static') result = { kind: 'known', level: node.level, entries: [{ id: node.id, p: 1 }] };
      else if (!node.event && node.roamer && roamFree(node.roamer)) result = { kind: 'known', entries: [{ id: node.roamer, p: 1 }] };
      else {
        const next = number++;
        try { result = previewWild(node, adv.chapter, next); }
        catch { result = { kind: 'unknown', entries: [] }; }
      }
      rows.push({ step: i + 1, ...result });
    }
    return rows;
  }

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
  // Runs in a row without a target before giving up for a while. A phenomenon is rare by nature; a fixed encounter that a
  // run holds only by chance gets enough runs that bad luck alone trips this 1% of the time.
  const emptyLimit = (phenomOnly, chance = 1) => (phenomOnly ? PH_EMPTY_RUNS : chance < 1 ? Math.max(5, Math.ceil(Math.log(0.01) / Math.log(1 - chance))) : 5);
  // Item steps on the current run: route items, town events, one-time finds and item phenomena
  function itemRun() {
    const adv = ADV(), nodes = Array.isArray(adv.nodes) ? adv.nodes : [];
    let last = -1;
    nodes.forEach((n, i) => { if (n?.type === 'item') last = i; });
    return { ch: adv.chapter, nodes, cur: Math.max(0, adv.node | 0), last };
  }

  // ---------- Queue planning ----------
  // Queue entries are { id, reg }: the species and its hunting destination, not an ownership boundary.
  function normQueue() {
    // A roaming lock saved by v2.5.0–2.5.2 becomes the first queue entry, hunted by the queue
    if (legacyRoamLock != null && ROAM()) {
      const id = +legacyRoamLock, reg = ROAM().GROUPS?.find((g) => g.ids?.includes(id))?.regions?.[0];
      legacyRoamLock = null;
      for (const k of ['roamLock', 'roamFrom', 'roamReturn']) store.del(k);
      if (reg) {
        queue = [{ id, reg }, ...queue.filter((e) => !(typeof e === 'object' && e.id === id && e.reg === reg))];
        qauto = true; store.set('qauto', true);
        saveQueue();
      }
    }
    if (!queue.some((e) => typeof e !== 'object')) return;
    const reg = curRegion();
    queue = queue.map((e) => (typeof e === 'object' ? e : { id: +e, reg }));
    saveQueue();
  }
  // Ordinary species follow the live game Pokédex, not historical capture stamps. Lost forms become pending again.
  // A roamer can only be caught once; never try to recatch one that was released.
  const isDone = (e) => (isRoamer(e.id) ? roamInfo(e.id).caught : inDex(e.id));
  const inQueue = (id) => queue.some((e) => e.id === id);
  // Prefer the current region when it has a source; otherwise use the best open-region source.
  // A roamer and a legend zone's Pokémon always belong to their own region.
  function queueReg(id) {
    if (isRoamer(id)) return roamInfo(id).regions[0] || curRegion();
    const zone = zoneFor(id);
    if (zone?.region) return zone.region;
    const here = curRegion();
    let best = null;
    try {
      if (spotIndex(here).has(id)) return here;
      for (const { key } of NS.STORY.REGIONS || []) {
        if (!key || key === here || !regionOpen(key)) continue;
        const spots = spotIndex(key).get(id);
        if (!spots?.length) continue;
        const rate = Math.max(...spots.map(spotRate));
        if (!best || rate > best.rate) best = { key, rate };
      }
    } catch {}
    return best?.key || here;
  }
  function enqueue(ids) {
    if (off || !NS || !ADV()) return 0;
    let added = 0;
    for (const id of ids) {
      if (!Number.isInteger(id) || id <= 0 || inQueue(id)) continue;
      queue.push({ id, reg: queueReg(id) }); added++;
    }
    if (added) saveQueue();
    return added;
  }
  // A missing form you can get by evolving a lower form that has a source: hunt that lower form and evolve it yourself.
  // Fewest item steps first, then the lowest stage. A level-up chain always qualifies; a chain that needs an item only
  // when the form has no source of its own, so a catchable form is never swapped for a shop purchase.
  // Family links without a level or item (Porygon2, Porygon-Z) are not evolutions in this game.
  const evoLink = (id) => { const l = NS.Game.PREVO?.[id]; return l && Number.isInteger(l.from) && (l.level || l.item) ? l : null; };
  const hasSource = (id) => { const reg = queueReg(id); return regionOpen(reg) && !!spotIndex(reg).get(id)?.length; };
  function evolvePlan(id, direct) {
    const steps = [];
    let best = null, items = 0;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      if (link.item) items++;
      if (hasSource(link.from) && (!best || items <= best.items)) best = { from: link.from, items, steps: [...steps] };
    }
    return best && !(best.items && direct) ? best : null;
  }
  const evolveHow = (steps) => steps.map((s) => {
    const time = NS.CONFIG?.TIME_EVOLUTIONS?.[s.to];
    return (s.item ? itemName(s.item) : `Lv ${s.level}`) + (time ? ' ' + cond(time).icon : '') + (s.party ? ' + ' + rawName(s.party) : '');
  }).join(' → ');
  // The nearest lower form held now, which can evolve before the queue brings another
  function ownedLower(id) {
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (inDex(link.from)) return link.from;
    return null;
  }
  // Pending queued forms the same rule reaches by evolving: each becomes its lower form in place, or goes when that
  // lower form is already queued. Caught entries and roamers stay.
  const lowerFor = (e) => (isRoamer(e.id) || isDone(e) ? null : evolvePlan(e.id, hasSource(e.id))?.from ?? null);
  function useLowerForms() {
    if (off || !NS || !ADV()) return 0;
    normQueue();
    const have = new Set(queue.map((e) => e.id));
    let n = 0;
    queue = queue.flatMap((e) => {
      const from = lowerFor(e);
      if (from == null) return [e];
      n++;
      if (have.has(from)) return [];
      have.add(from);
      return [{ id: from, reg: queueReg(from) }];
    });
    if (n) saveQueue();
    return n;
  }
  // National species in the same region ranges as the game's Pokédex. Read its ownership API so daycare,
  // underground and trading Pokémon count exactly as they do in the game; an evolved descendant is not its parent.
  function missingDex() {
    const regions = (NS.STORY.REGIONS || []).filter((r) => r.dex && regionOpen(r.key));
    const scope = dexScope === 'current' ? curRegion() : dexScope;
    const ranges = regions.filter((r) => scope === 'open' || r.key === scope).map((r) => r.dex);
    const rows = [];
    for (const mon of NS.POKEDEX || []) {
      const id = mon.id;
      if (!Number.isInteger(id) || !ranges.some(([a, b]) => id >= a && id <= b) || inDex(id)) continue;
      const lost = !!NS.Game.S.dex?.[id];
      if (dexFilter === 'lost' && !lost || dexFilter === 'never' && lost) continue;
      const reg = queueReg(id), roam = isRoamer(id), r = roam ? roamInfo(id) : null, zone = roam ? null : zoneInfo(id);
      const spots = regionOpen(reg) ? roam ? roamSpots(id) : spotIndex(reg).get(id) || [] : [];
      const best = spots.reduce((a, b) => !a || spotRate(b) > spotRate(a) ? b : a, null);
      // A legend zone's Pokémon waits in the queue until the game opens its zone
      const huntable = roam ? r.unlocked && !r.caught && regionOpen(reg) : zone ? regionOpen(reg) && !zone.spent : spots.length > 0;
      // The species to queue for this row: its lower form when you evolve it yourself, else itself when it has a source
      const plan = roam || zone ? null : evolvePlan(id, huntable);
      const add = plan ? plan.from : huntable ? id : null;
      rows.push({ id, reg, lost, huntable, plan, add, spot: best, zone, roamerCaught: !!r?.caught, queued: add != null && inQueue(add) });
    }
    return rows;
  }
  // How the game hands out a Pokémon outside the wild, read from the tables its own Pokédex "where to find" list uses:
  // story gifts (a calmed spirit's too), story eggs, revived fossils, eggs found on a route, trades, Game Corner prizes,
  // daycare eggs, honey trees, the weather a form hatches in, Arceus plates and the world boss. Shown, never automated.
  let howCache = null, howBranchStamp = '', howBranches = [];
  // A few story gifts have live getters selected by the starter. Rebuild only when their exposed choices change.
  const howBranchKey = () => howBranches.map((s) => s.gift?.choices?.join(',') || '').join('|');
  function howIndex() {
    if (howCache && howBranchStamp === howBranchKey()) return howCache;
    const map = new Map(), CH = NS.STORY.CHAPTERS || [];
    const add = (id, h) => { if (!Number.isInteger(id)) return; if (!map.has(id)) map.set(id, []); map.get(id).push(h); };
    howBranches = [];
    CH.forEach((c, ch) => (c?.steps || []).forEach((s) => {
      const gift = s.kind === 'gift' ? s.gift : s.kind === 'static' ? s.reward : null;
      const give = (g, extra = {}) => { for (const id of g?.choices || []) add(id, { k: 'gift', ch, s, once: g.key, choices: g.choices, badge: s.badge, ...extra }); };
      if (s.kind === 'gift' && s.byStarter) {
        howBranches.push(s);
        const starterKey = s.byStarter.starter;
        const starterChoices = CH.flatMap((c) => c?.steps || []).find((s) => s.kind === 'gift' && s.gift?.key === starterKey)?.gift.choices || [];
        const branches = Object.entries(s.byStarter).filter(([, b]) => b?.gift);
        for (const [id, b] of branches) give(b.gift, { starterKey, starterChoices, starter: [+id] });
        if (!branches.some(([, b]) => b.gift.key === gift?.key && b.gift.choices?.join(',') === gift?.choices?.join(','))) {
          give(gift, { starterKey, starterChoices, starter: starterChoices.filter((id) => !s.byStarter[id]?.gift) });
        }
      } else give(gift);
      if (s.kind === 'egg') for (const id of [].concat(s.id)) add(id, { k: 'egg', ch, s, once: s.once, choices: [].concat(s.id) });
      if (s.kind === 'trade') for (const [item, id] of s.offers || []) add(id, { k: 'fossil', ch, s, item });
      if (s.kind === 'route') for (const [key, e] of Object.entries(s.loot || {})) { const m = /^egg:(\d+)$/.exec(key); if (m && e) add(+m[1], { k: 'drop', ch, s, e, once: key, badge: e.badge }); }
    }));
    for (const [place, list] of Object.entries(NS.STORY.TOWN_TRADES || {})) {
      const ch = CH.findIndex((c) => c?.steps?.some((s) => s.kind === 'heal' && s.name === place));
      for (const [give, id] of list || []) add(id, { k: 'trade', ch: ch >= 0 ? ch : undefined, place, give, trade: `${give}>${id}` });
    }
    for (const c of NS.CONFIG?.CASINOS || []) for (const p of c.prizes || []) add(p.id, { k: 'casino', name: c.name, price: p.price, regions: c.regions, badge: c.after });
    for (const [from, id] of Object.entries(NS.CONFIG?.PENSION?.LAYS || {})) if (+from !== id) add(id, { k: 'lays', from: +from });
    howBranchStamp = howBranchKey();
    return (howCache = map);
  }
  // Availability is live, not part of the static index: claiming one gift must not hide another source.
  function howState(h) {
    const adv = ADV(), done = !!(h.once && adv.gifts?.[h.once] || h.trade && NS.Game.S.npcTrades?.includes(h.trade));
    let chosen = adv.gifts?.[h.starterKey];
    if (h.starterKey && NS.STORY.starterOf) chosen = NS.STORY.starterOf(h.starterKey, h.starterChoices);
    const blocked = !!h.starter && Number.isInteger(chosen) && !h.starter.includes(chosen);
    const locked = h.k === 'later' || h.ch != null && (h.ch > (adv.unlocked | 0) || !regionOpen(regionOfCh(h.ch))) ||
      !!h.regions?.length && !h.regions.some(regionOpen) || !!h.badge && !adv.badges?.includes(h.badge) || !!h.starter && !Number.isInteger(chosen);
    return { ...h, done, blocked, locked: !!locked };
  }
  // The first chapter you have not reached where a species is wild or a fixed encounter, rebuilt once an hour like the
  // game's own Pokédex list
  let laterCache = { stamp: '', map: null };
  function laterIndex() {
    const from = (ADV().unlocked | 0) + 1, stamp = from + '|' + Math.floor(gameNow() / HOUR);
    if (laterCache.stamp === stamp) return laterCache.map;
    const map = new Map(), CH = NS.STORY.CHAPTERS, add = (id, ch, s) => { if (!map.has(id)) map.set(id, { k: 'later', ch, s }); };
    for (let ch = from; ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      steps.forEach((s, i) => { if (s.wild !== 0) for (const e of stepPool(ch, steps, i)) add(e.id, ch, s); });
      for (const s of CH[ch].steps || []) if (s.kind === 'static' && !s.spirit && !s.shiny && Number.isInteger(s.id) && s.id > 0) add(s.id, ch, s);
    }
    laterCache = { stamp, map };
    return map;
  }
  function howOf(id) {
    const list = [...(howIndex().get(id) || [])], later = laterIndex().get(id);
    if (later) list.push(later);
    const C = NS.CONFIG || {}, base = NS.FORMS?.baseOf?.(id) ?? id, form = (NS.FORMS?.LIST || []).find((f) => f.id === id);
    if ((C.DAILY_SPOTS || []).some((d) => d.honey && +d.pool?.[base] > 0)) list.push({ k: 'honey' });
    if ((C.DAILY_SPOTS || []).some((d) => !d.honey && d.id === id)) list.push({ k: 'daily' });
    if (form?.weather) list.push({ k: 'hatch', base: form.base, weather: form.weather });
    if (form?.plate) list.push({ k: 'plate', plate: form.plate });
    if (id === 493 && C.WORLDBOSS) list.push({ k: 'boss' });
    const family = NS.Game.DEX?.[id]?.baby ? NS.EVOLUTIONS?.[id]?.[0]?.to : null;
    if (family) list.push({ k: 'family', from: family });
    if ((NS.POKEDEX || []).find((m) => m.id === id)?.unique) list.push({ k: 'unique' });
    const link = evoLink(id);
    if (link) list.push({ k: 'evolve', from: link.from });
    const rank = (h) => h.done || h.blocked ? 2 : h.locked ? 1 : 0;
    return list.map(howState).sort((a, b) => rank(a) - rank(b));
  }
  const pendingQueue = () => queue.filter((e) => !isDone(e));
  const qKey = (e) => e.id + ':' + e.reg;
  const skipUntil = new Map();   // `${id}:${ch}` -> time; set when a chapter keeps giving runs without the target
  // Battles one run costs when it replays `upto` battles in: the extra steps after the target and the restart itself
  const runCost = (upto) => upto + (extraMin + extraMax) / 2 + 1;
  const spotRate = (s) => (s?.on ? s.exp / runCost(s.upto) : 0);
  const rateText = (s) => { const r = spotRate(s); return r > 0 ? ' · ' + T().qRate(Math.max(1, Math.round(1 / r))) : ''; };
  // Of the chapters where a queued Pokémon can be caught now, go where it comes most often per battle played.
  // Other queued Pokémon the same runs meet count half, as long as the first one keeps at least half its best
  // rate there; the current chapter stays unless another is more than 10% better.
  function pickSpot(spots, others, curCh) {
    const scored = spots.map((s) => {
      let upto = s.upto, val = s.exp;
      for (const list of others) {
        const o = list.find((x) => x.ch === s.ch);
        if (o) { upto = Math.max(upto, o.upto); val += o.exp / 2; }
      }
      const cost = runCost(upto);
      return { s, lead: s.exp / cost, all: val / cost };
    });
    const top = Math.max(...scored.map((x) => x.lead));
    const fit = scored.filter((x) => x.lead >= top / 2).sort((a, b) => b.all - a.all || a.s.ch - b.s.ch);
    const here = fit.find((x) => x.s.ch === curCh);
    return (here && here.all >= fit[0].all * 0.9 ? here : fit[0]).s;
  }
  // A one-shot ordering aid, not a second planner: use the same rate/overlap choice, then group destinations.
  // Keep entry regions and equal-destination priorities intact; unavailable sources stay last in their region.
  function sortQueue() {
    if (off || !NS || !ADV()) return;
    normQueue();
    const groups = new Map(), done = [], here = curRegion(), curCh = ADV().chapter;
    for (const e of queue) {
      if (isDone(e)) { done.push(e); continue; }
      const spots = regionOpen(e.reg) ? isRoamer(e.id) ? roamSpots(e.id) : spotIndex(e.reg).get(e.id) || [] : [];
      if (!groups.has(e.reg)) groups.set(e.reg, []);
      groups.get(e.reg).push({ e, spots, on: spots.filter((s) => s.on), ch: Infinity });
    }
    const ordered = [];
    const regions = [...groups.keys()].sort((a, b) => Number(b === here) - Number(a === here));
    for (const reg of regions) {
      const rows = groups.get(reg);
      for (const r of rows) {
        if (r.on.length) r.ch = pickSpot(r.on, rows.filter((o) => o !== r).map((o) => o.on), curCh).ch;
        else if (r.spots.length) r.ch = Math.min(...r.spots.map((s) => s.ch));
      }
      rows.sort((a, b) => Number(b.ch === curCh) - Number(a.ch === curCh) || a.ch - b.ch);
      for (const r of rows) ordered.push(r.e);
    }
    queue = ordered.concat(done);
    saveQueue(); // Cancel a delayed move chosen for the old priority order.
  }

  // The first entry, in queue order, that can be caught somewhere right now, in any region you can enter.
  // The game swaps wallets and teams only across the two sides of an unfinished new-region expedition (S.link).
  function queuePlan() {
    const entries = pendingQueue().filter((e) => regionOpen(e.reg));
    const idx = new Map();   // qKey -> spots
    if (!entries.length) return { entries, idx, pick: null };
    for (const e of entries) idx.set(qKey(e), isRoamer(e.id) ? roamSpots(e.id) : spotIndex(e.reg).get(e.id) || []);
    // The game's auto capture only gates regular encounters; it always throws at a roamer or in a legend zone
    const capOn = ADV().capture?.on !== false;
    const live = (e) => (capOn || isRoamer(e.id) ? idx.get(qKey(e)).filter((r) => r.on && !((skipUntil.get(e.id + ':' + r.ch) || 0) > Date.now())) : []);
    for (const e of entries) {
      const { id, reg } = e, spots = live(e);
      if (zoneInfo(id)?.open) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: zoneFor(id).id } };
      if (!spots.length) {
        if (isRoamer(id) && roamLanding(id)) return { entries, idx, pick: { id, reg, ch: null, ph: null, zone: null } };
        continue;
      }
      const spot = pickSpot(spots, entries.filter((o) => o !== e).map(live), ADV().chapter);
      return { entries, idx, pick: { id, reg, ch: spot.ch, ph: spot.ph || null, zone: null, chance: spot.chance ?? 1 } };
    }
    return { entries, idx, pick: null };
  }
  // Use the same capture eligibility as the planner, including when a delayed replay is rechecked.
  function queueTargetsIn(plan, ch) {
    const capOn = ADV().capture?.on !== false;
    return new Set(plan.entries.filter((e) => (capOn || isRoamer(e.id)) && (plan.idx.get(qKey(e)) || []).some((r) => r.ch === ch && r.on)).map((e) => e.id));
  }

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
  // The chapter where a free roamer can be met now, in any region you can enter; null while it moves
  function roamChapter(id) {
    const r = roamInfo(id), ch = r.at?.ch;
    return r.unlocked && !r.caught && r.at && r.at.until > gameNow() && Number.isInteger(ch) && ch >= 0 &&
      ch <= (ADV().unlocked | 0) && regionOpen(regionOfCh(ch)) ? ch : null;
  }
  const isRoamer = (id) => !!ROAM()?.GROUPS?.some((g) => g.ids?.includes(id));
  // A roamer has no spawn table. Each run of the chapter the save puts it in meets it once, and a run built
  // before it moved still meets it on the node that holds it.
  function roamSpots(id) {
    if (!roamFree(id)) return [];
    const adv = ADV(), cur = adv.node | 0, nodes = Array.isArray(adv.nodes) ? adv.nodes : [], out = [];
    const spot = (ch, upto) => ({ ch, on: true, exp: 1, upto, when: new Set(), occ: [] });
    const at = nodes.findIndex((n, i) => i >= cur && n?.type === 'wild' && n.roamer === id);
    if (at >= 0) out.push(spot(adv.chapter, nodes.slice(cur, at + 1).filter((n) => n?.type === 'wild' || n?.type === 'trainer').length));
    const ch = roamChapter(id);
    if (ch != null && !out.some((s) => s.ch === ch)) out.push(spot(ch, battlesBy(ch).total));
    return out;
  }
  // It has just left its chapter; the game's next weather tick sets it down again, so wait rather than move on
  function roamLanding(id) {
    const r = roamInfo(id), now = gameNow();
    return r.unlocked && !r.caught && r.regions.some(regionOpen) && !!r.at && r.at.until <= now && now - r.at.until < 120000;
  }
  // Runs that keep missing a target: try other entries for a while. A roamer is skipped until the game moves it.
  const skipFor = (id) => { const at = isRoamer(id) && roamInfo(id).at; return at ? Math.max(60000, at.until - gameNow()) : 10 * 60000; };

  // ---------- Legend zones ----------
  // A legend zone (the legendary panels on the map) holds one legendary, or one of its forms a week. Once you go in, the
  // game repeats the zone by itself, win or lose, until that Pokémon is caught or the zone's time window shuts, then goes
  // back to the chapter you came from. The queue goes in only in the game's own "open" state: a wall inscription, a
  // closed time or moon window and an unmet condition wait for you or the clock. The world boss is not hunted.
  const LZ = () => { try { return NS.LegendZones || null; } catch { return null; } };
  const zoneFor = (id) => { try { const z = LZ()?.zoneOf(id); return z && !z.wb ? z : null; } catch { return null; } };
  const ZONE_LOSSES = 5;
  let zoneRun = null;          // the zone the queue went into on this page: { ref, zone, foe, back, where, nodes, lost, tries }
  const zoneLost = new Set();  // Pokémon it gave up on, until queue hunting is switched off and on
  // A queued Pokémon's zone, its state and this week's form; open when the queue may go in now
  function zoneInfo(id) {
    const z = zoneFor(id);
    if (!z) return null;
    let state = 'locked', foe = null;
    try { state = LZ().state(z); foe = LZ().foe(z); } catch {}
    const lost = zoneLost.has(id), spent = !!z.forms && !!NS.Game.S.dex?.[id];
    return { zone: z, state, foe, lost, spent, open: state === 'open' && foe === id && regionOpen(z.region) && !lost && !spent };
  }
  const zoneName = (z) => (z.region && z.region !== curRegion() ? `${regionName(z.region)} · ` : '') + tr(z.zone || '');
  const legTries = (id) => { try { return +NS.Game.S.legTries?.[id] || 0; } catch { return 0; } };
  // Still in the zone the queue went into: the game keeps the same zone record while it repeats the zone
  const ownZone = (adv) => !!adv.zone && adv.zone === zoneRun?.ref;
  // When a closed zone's time or moon window opens next, within 24 hours
  function zoneNext(z) {
    const open = (t) => (z.moon ? condAt('night', t) && LZ().moon(t) === z.moon : z.when ? condAt(z.when === 'night' ? 'night' : 'day', t) : true);
    try { return changeTimes(gameNow()).find(open) ?? null; } catch { return null; }
  }

  // ---------- When a waiting entry can be caught next ----------
  // Day phases, tides and seasons follow the clock. The game draws each chapter's weather per hour from a fixed
  // seed and forecasts it itself (WEATHER.hours, 24 hours ahead). Where a roamer moves next is drawn when it moves.
  const HOUR = 3600e3, AHEAD = 24 * HOUR;
  const CLOCK_KEYS = ['morning', 'day', 'night', 'tide-low', 'tide-high'];
  const isSeason = (k) => (NS.DAYTIME?.SEASONS || []).some((s) => s.key === k);
  // Like the game: a forced phase, or the first chapter until it is cleared (always day), holds whatever the clock says
  function phaseAt(t) {
    const D = NS.DAYTIME;
    if (t == null) { const k = D.phase().key; return k === 'night' ? 2 : k === 'morning' ? 0 : 1; }
    if (D.forced) return D.PHASES.findIndex((p) => p.key === D.forced);
    const adv = ADV();
    if (NS.STORY.CHAPTERS[adv.chapter]?.day && !(adv.unlocked > adv.chapter)) return 1;
    return D.indexAt(new Date(t));
  }
  // Whether a condition holds at time t (now when null); a weather key compares with the step's weather then
  function condAt(key, t = null, weather = null) {
    try {
      if (key === 'morning' || key === 'day' || key === 'night') { const i = phaseAt(t); return key === 'night' ? i === 2 : key === 'day' ? i !== 2 : i === 0; }
      if (key === 'tide-low' || key === 'tide-high') return NS.STORY.lowTide(t ?? undefined) === (key === 'tide-low');
      if (isSeason(key)) return NS.DAYTIME.season(t ?? undefined)?.key === key;
      return weather != null && weather === key;
    } catch { return false; }
  }
  // The game's own 24-hour weather forecast for one step, kept for the current hour
  let wxCache = { hour: -1, map: new Map() };
  function stepForecast(ch, step) {
    const hour = Math.floor(gameNow() / HOUR);
    if (wxCache.hour !== hour) wxCache = { hour, map: new Map() };
    const key = ch + '|' + step.kind + '|' + step.name;   // a fixed encounter can share its route's name, not its climate
    if (!wxCache.map.has(key)) {
      let list = null;
      try { list = NS.WEATHER.hours({ ch, name: step.name, bg: step.bg, climate: step.climate, indoor: step.indoor, areas: step.areas }, 24); } catch {}
      wxCache.map.set(key, Array.isArray(list) ? list : null);
    }
    return wxCache.map.get(key);
  }
  const weatherIn = (list, t) => { let key = null; for (const h of list || []) { if (!(h.at <= t)) break; key = h.key; } return key; };
  // Moments in the next 24 hours when a condition can change: weather hours, tides, day phases, the season
  function changeTimes(now) {
    const end = now + AHEAD, out = new Set();
    const add = (t) => { if (t > now && t <= end) out.add(t); };
    const slot = Math.max(60000, +NS.CONFIG?.WEATHER?.SLOT_MS || HOUR), tide = Math.max(60000, +NS.STORY?.TIDE_MS || 3 * HOUR);
    for (let t = (Math.floor(now / slot) + 1) * slot; t <= end; t += slot) add(t);
    for (let t = (Math.floor(now / tide) + 1) * tide; t <= end; t += tide) add(t);
    const d = new Date(now);
    for (let day = 0; day <= 1; day++) for (const p of NS.DAYTIME?.PHASES || []) add(new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, p.from).getTime());
    try { add(NS.DAYTIME.seasonUntil(now)); } catch {}
    return [...out].sort((a, b) => a - b);
  }
  // The first of those moments when one of the spot's steps gives the species, or null
  function spotNext(spot, times) {
    let best = null;
    for (const o of spot.occ || []) {
      if (!o.any) continue;   // off for a reason the clock does not change
      const wx = [...o.need, ...o.any].every((k) => CLOCK_KEYS.includes(k) || isSeason(k)) ? null : stepForecast(spot.ch, o.step);
      const holds = (t) => { const w = weatherIn(wx, t); return o.need.every((k) => condAt(k, t, w)) && (!o.any.length || o.any.some((k) => condAt(k, t, w))); };
      const at = times.find((t) => (best == null || t < best) && holds(t));
      if (at != null) best = at;
    }
    return best;
  }
  // When an entry that cannot be caught now first can be, within 24 hours (cached per minute)
  let nextCache = { stamp: '', map: new Map() };
  function entryNext(e, spots) {
    const stamp = spotCache.stamp + '|' + Math.floor(Date.now() / 60000);
    if (nextCache.stamp !== stamp) nextCache = { stamp, map: new Map() };
    if (!nextCache.map.has(qKey(e))) {
      const times = changeTimes(gameNow());
      let best = null;
      for (const s of spots || []) { const at = spotNext(s, times); if (at != null && (!best || at < best.at)) best = { at, spot: s }; }
      nextCache.map.set(qKey(e), best);
    }
    return nextCache.map.get(qKey(e));
  }
  // The waiting entry that can be caught soonest, for the status line
  function soonest(plan) {
    if (ADV().capture?.on === false) return null;
    let best = null;
    for (const e of plan.entries) {
      const spots = plan.idx.get(qKey(e)) || [], zone = zoneInfo(e.id);
      let at = null;
      if (zone) at = zone.state === 'closed' && !zone.lost ? zoneNext(zone.zone) : null;
      else if (!isRoamer(e.id) && !spots.some((r) => r.on)) at = entryNext(e, spots)?.at ?? null;
      if (at != null && (!best || at < best.at)) best = { id: e.id, at };
    }
    return best;
  }
  const fmtAt = (t) => {
    const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === new Date(gameNow()).toDateString() ? hm : `${T().tomorrow} ${hm}`;
  };

  // ---------- Automatic moves ----------
  let replays = 0, emptyRuns = 0, pausedByGuard = false, status = '', queued = null, lastSwitch = 0;
  // Queue misses belong to its current priority target and chapter, not to incidental targets in the run.
  let queueEmpty = null;
  // The newest chapter's run that was in progress when the queue wanted to leave; it is played out first
  let frontWait = null;
  // Runs in a row without an item step, counted per chapter. A chapter reaching here has item routes, so this only
  // trips when the game stops placing item steps there; another chapter or toggling the switch starts afresh.
  const ITEM_EMPTY_RUNS = 10;
  let itemEmpty = null;
  const itemPaused = (ch) => itemEmpty?.ch === ch && itemEmpty.count >= ITEM_EMPTY_RUNS;
  // The queue takes over from chapter replays, which follow either targets or item steps
  const autoMode = () => (qauto ? 'queue' : itemAuto ? 'items' : auto ? 'chapter' : null);
  function canAutomate() {
    if (off) return false;
    if (isOff() || warned()) { shutDown(); return false; }
    const adv = ADV(), catchUp = NS?.CatchUp, mode = autoMode();
    if (!ownsGameLock() || !mode || !adv || document.hidden || restoring || catchUp?.held || catchUp?.pending || catchUp?.busy || adv.paused) return false;
    // Inside an event, League, tower or legend zone nothing moves, except the queue leaving a zone it went into
    if (special(adv)) return mode === 'queue' && ownZone(adv);
    if (mode === 'queue') return adv.capture?.on !== false || !!queuePlan().pick;
    if (mode === 'items') return itemRoutes(adv.chapter).length > 0 && !itemPaused(adv.chapter);
    return !pausedByGuard && picks.size > 0;
  }
  // Moves use the game's own calls: on the Adventure screen its buttons' handlers; on any other screen the call those
  // handlers make, so the game stays on the screen you are using.
  function moveTo(kind, ch) {
    if (kind === 'zone') return enterZone(ch);
    if (!onAdventure()) return NS.Adventure.setChapter(ch) === true;
    if (kind === 'go') NS.Screens.adventure.goChapter(ch);
    else NS.Screens.adventure.restartChapter(ch);
    return true;
  }
  // The map's fight call for a legend zone, only while the game calls the zone open: the same call would also open a
  // wall inscription, which is yours to read
  function enterZone(id) {
    const L = LZ(), z = L?.get(id);
    if (!z || L.state(z) !== 'open') return false;
    if (onAdventure()) NS.Screens.adventure.goZone(id); else NS.Adventure.startZone(id);
    const adv = ADV(), zone = adv.zone;
    if (zone?.id !== id || zone.riddle || zone.elite) return false;
    zoneRun = { ref: zone, zone: id, foe: zone.foe, back: Number.isInteger(zone.back) ? zone.back : adv.chapter, where: zoneName(z), nodes: adv.nodes, lost: 0, tries: legTries(zone.foe) };
    return true;
  }
  function schedule(kind, ch, stillValid) {
    if (queued || !canAutomate()) return;
    const source = ADV(), nodes = source.nodes, chapter = source.chapter, mode = autoMode();
    queued = setTimeout(() => {
      queued = null;
      try {
        // Catch registration can change between watcher ticks and this callback.
        checkCatch();
        const adv = ADV();
        if (!canAutomate() || autoMode() !== mode || adv.nodes !== nodes || adv.chapter !== chapter || !stillValid()) return;
        if (!moveTo(kind, ch)) return;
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
    const nodes = m.nodes, ch = m.ch, limit = emptyLimit(m.phOnly, m.chance);
    schedule('restart', ch, () => {
      const r = runInfo(picks);
      if (r.nodes !== nodes || r.ch !== ch || r.cur <= replayAt(r)) return false;
      if (r.last < 0 && !chapterSpecies(ch).some((s) => s.on && picks.has(s.id))) return false;
      if (r.last === -1 && ++emptyRuns > limit) { pausedByGuard = true; status = T().paused; return false; }
      return true;
    });
  }

  // Item replay: once the run passes its last item step, restart the chapter; a run without one restarts right away
  function itemTick() {
    const adv = ADV();
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    const r = itemRun();
    if (!itemRoutes(r.ch).length) { cancelQueued(); status = T().itemNoRoute; return; }
    if (itemPaused(r.ch)) { status = T().itemPaused(ITEM_EMPTY_RUNS); return; }
    if (r.cur <= r.last) { status = T().willReplay(r.last + 1); return; }
    const { nodes, ch } = r;
    schedule('restart', ch, () => {
      const rr = itemRun();
      if (rr.nodes !== nodes || rr.ch !== ch || rr.cur <= rr.last) return false;
      if (itemEmpty?.ch !== ch) itemEmpty = { ch, count: 0 };
      if (rr.last >= 0) itemEmpty.count = 0;
      else if (++itemEmpty.count >= ITEM_EMPTY_RUNS) return false;
      return true;
    });
  }

  function queueTick() {
    const adv = ADV();
    if (!qauto) return;
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    if (zoneRun && !ownZone(adv)) zoneRun = null;   // its zone ended: a catch, a shut window or a move away
    if (zoneRun) { zoneTick(adv); return; }
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    const plan = queuePlan();
    if (!plan.pick) queueEmpty = null;
    const frontier = frontierChapter();
    if (adv.chapter !== frontier || !plan.pick || plan.pick.ch === adv.chapter) frontWait = null;
    // With the game's auto capture off, only roamers and legend zones can still be caught
    if (!plan.pick && adv.capture?.on === false) { cancelQueued(); status = T().qCaptureOff; return; }
    if (!plan.pick) {
      // Nothing catchable now: push the newest chapter, in whichever region, and name the entry due next
      const left = pendingQueue().length, next = left ? soonest(plan) : null;
      status = !left ? T().qAllDone : next ? T().qIdleNext(rawName(next.id), fmtAt(next.at)) : T().qIdle;
      if (adv.chapter !== frontier && !NS.STORY.CHAPTERS[frontier]?.league && Date.now() - lastSwitch > 15000) schedule('go', frontier, () =>
        frontierChapter() === frontier && !queuePlan().pick);
      return;
    }
    const { id, reg, ch, zone } = plan.pick;
    if (!queueEmpty || queueEmpty.id !== id || queueEmpty.ch !== ch) queueEmpty = { id, ch, count: 0 };
    const guard = queueEmpty;
    const name = rawName(id);
    if (ch == null && zone == null) { cancelQueued(); status = T().qRoamMoving(name); return; }
    if (zone != null || adv.chapter !== ch) {
      // Switching chapters restarts the run at step 1, and a zone builds its own. In the newest chapter the run in
      // progress is played out first; any later run is left at once, so a short first step cannot make the switch
      // miss its moment.
      if (adv.chapter === frontier && (adv.node | 0) > 0) {
        if (!frontWait) frontWait = adv.nodes;
        if (frontWait === adv.nodes) { status = T().qWaitFront(name); return; }
      }
      status = zone != null ? T().qZoneGo(name, zoneName(zoneFor(id))) : T().qHunting(name, placeName(ch));
      if (Date.now() - lastSwitch < 15000) return;
      schedule(zone != null ? 'zone' : 'go', zone ?? ch, () => {
        const a = ADV(), next = queuePlan().pick;
        const latest = frontierChapter();
        const midRun = a.chapter === latest && (a.node | 0) > 0 && (!frontWait || frontWait === a.nodes);
        return next?.id === id && next.reg === reg && next.ch === ch && next.zone === zone && !midRun;
      });
      return;
    }
    // In the right chapter: replay after the last step that still has something from the queue
    const targets = queueTargetsIn(plan, ch);
    const r = runInfo(targets);
    const after = replayAt(r);
    status = T().qHunting(name, placeName(ch));
    if (r.hits.some((hit) => hit.includes(id))) guard.count = 0;
    if (r.cur <= after) return;
    const nodes = r.nodes;
    schedule('restart', ch, () => {
      const a = ADV(), fresh = queuePlan();
      if (a.nodes !== nodes || a.chapter !== ch || fresh.pick?.id !== id || fresh.pick.ch !== ch || queueEmpty !== guard) return false;
      const rr = runInfo(queueTargetsIn(fresh, ch));
      if (rr.cur <= replayAt(rr)) return false;
      if (rr.hits.some((hit) => hit.includes(id))) guard.count = 0;
      else if (++guard.count > emptyLimit(!!fresh.pick.ph, fresh.pick.chance)) { skipUntil.set(id + ':' + ch, Date.now() + skipFor(id)); queueEmpty = null; return false; }
      return true;
    });
  }
  // In a legend zone the queue went into. The game repeats it until the catch; a run that ends without a throw at the
  // legendary was lost. After ZONE_LOSSES lost runs in a row, go back to the chapter the zone came from and leave that
  // Pokémon until queue hunting is switched off and on again.
  function zoneTick(adv) {
    const run = zoneRun, name = rawName(run.foe);
    if (!inQueue(run.foe)) {
      status = T().qZoneRemoved(name);
      schedule('go', run.back, () => zoneRun === run && ownZone(ADV()) && !inQueue(run.foe));
      return;
    }
    if (adv.nodes !== run.nodes) {
      run.lost = legTries(run.foe) > run.tries ? 0 : run.lost + 1;
      run.nodes = adv.nodes;
      run.tries = legTries(run.foe);
    }
    if (run.lost < ZONE_LOSSES) { cancelQueued(); status = T().qZoneIn(name, run.where); return; }
    status = T().qZoneOut(name);
    schedule('go', run.back, () => {
      if (zoneRun !== run || !ownZone(ADV())) return false;
      zoneLost.add(run.foe);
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
    if (off) return;
    if (isOff() || warned()) { shutDown(); return; }
    if (!ownsGameLock()) return;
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
      const now = { n: countOf(S, w.id), dex: regCaught(w.id, w.reg), owned: inDex(w.id) };
      const prev = catchBase.get(k);
      catchBase.set(k, now);
      if (prev && ((w.queued && now.owned && !prev.owned) || (now.dex && !prev.dex) || (w.reg === here && now.n > prev.n))) onCaught(w.id, w.queued, w.pick);
    }
    for (const k of [...catchBase.keys()]) if (!watch.has(k)) catchBase.delete(k);
  }
  function onCaught(id, isQueued, isPick) {
    let msg;
    cancelQueued();
    emptyRuns = 0;
    if (queueEmpty?.id === id) queueEmpty = null;
    if (isQueued) spotCache.stamp = '';
    if (isPick && !qauto) {
      // Only target replay turns off on a catch; item replay keeps going
      msg = auto ? T().got(rawName(id)) : T().gotPick(rawName(id));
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
    let ch = null;
    if (qauto) {
      const plan = queuePlan(); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (itemAuto) {
      if (itemRoutes(adv.chapter).length && !itemPaused(adv.chapter)) ch = adv.chapter;
    } else if (auto && !pausedByGuard && picks.size && chapterSpecies(adv.chapter).some((x) => x.on && picks.has(x.id))) ch = adv.chapter;
    return ch != null && ch !== (adv.unlocked | 0) ? ch : null;
  }
  // Chapter numbers and the game's canonical League loop keys are both valid saved loops.
  const loopList = (v) => Array.isArray(v) ? v.filter((key) => Number.isInteger(key)
    ? key >= 0 && key < NS.STORY.CHAPTERS.length
    : typeof key === 'string' && NS.STORY.CHAPTERS.some((ch, i) => ch?.league && NS.Adventure.loopKey(i) === key)) : null;
  const trainerKey = () => { const t = NS.Game.S.trainer; return t ? `${t.since ?? ''}:${t.id ?? ''}` : ''; };
  function setLoops(list) {
    if (!ownsGameLock() || !ADV()) return false;
    const A = NS.Adventure;
    for (const c of [...(ADV().loops || [])]) if (!list.includes(c)) A.toggleLoop(c);
    for (const c of list) if (!A.isLooping(c)) A.toggleLoop(c);
    try { NS.Game.save(); } catch {}
    return true;
  }
  function onHide() {
    if (off) return;
    if (isOff() || warned()) { shutDown(); return; }
    cancelQueued();
    if (!NS || !ADV() || !ownsGameLock() || store.get(LOOP_KEY, null)) return;
    let ch = null;
    try { ch = huntingChapter(); } catch {}
    if (ch == null) return;
    try {
      if (store.set(LOOP_KEY, { who: trainerKey(), loops: [...(ADV().loops || [])], set: [ch] })) setLoops([ch]);
    } catch {}
  }
  // A backup belongs to one trainer and is applied only while the loops are still what the hunt set.
  // Up to v2.7.0 it was a bare list: restore that only while a single hunt loop is still set.
  function backupFits(backup, loops) {
    if (Array.isArray(backup)) return loops.length === 1;
    return !!backup && typeof backup === 'object' && backup.who === trainerKey() && Array.isArray(backup.set) &&
      loops.length === backup.set.length && loops.every((c) => backup.set.includes(c));
  }
  let restoring = false;
  async function restoreLoops() {
    if (restoring || off || !NS || !ADV() || !ownsGameLock()) return;
    const backup = store.get(LOOP_KEY, null);
    if (!backup) return;
    restoring = true;
    try {
      await new Promise((r) => setTimeout(r, 1500));
      for (let i = 0; i < 1200; i++) {   // wait for the game's catch-up to finish first
        if (document.hidden || off || !ownsGameLock()) return;
        const C = NS.CatchUp;
        if (!C || !(C.held || C.pending || C.busy)) break;
        await new Promise((r) => setTimeout(r, 500));
      }
      if (document.hidden || off || !ownsGameLock()) return;
      const loops = loopList(Array.isArray(backup) ? backup : backup.loops);
      if (loops && backupFits(backup, ADV().loops || []) && !setLoops(loops)) return;
      store.del(LOOP_KEY);
    } catch {} finally { restoring = false; }
    tick(true);
  }
  document.addEventListener('visibilitychange', () => { if (off) return; if (document.hidden) onHide(); else restoreLoops(); });

  // ---------- Server tool warning ----------
  // The server can send a warning that names a tool and sets a ban date. The game keeps it in the save
  // (S.toolWarn) and shows a red banner (#tool-warn); what the server bases it on is not visible here. Once any
  // such warning shows, Catch Compass stops all work immediately, cancels the pending move, restores chapter
  // loops and records seal-pc-off. Only a static notice remains for two to five minutes before reloading to remove
  // the hook. Egg Stargazing reads the same flag. The random UI grace period never permits continued automation.
  // Function declarations hoist: the startup check calls isOff before this section runs.
  function isOff() { try { return localStorage.getItem('seal-pc-off') != null; } catch { return false; } }
  function offNotice() {
    console.warn('[Catch Compass] Off for good after a server tool warning. Remove it in your userscript manager. / ' +
      '收到服务器的违规插件警告后，按图索骥已永久停用，请在脚本管理器里删除它。');
  }
  const warned = () => { try { return !!NS?.Game?.S?.toolWarn || !!document.getElementById('tool-warn'); } catch { return false; } };
  const cleanups = [];   // undo the panel, observers and timers; run newest first
  let off = false;
  function shutDown() {
    if (off) return;
    off = true;
    cancelQueued();
    auto = qauto = itemAuto = false;
    legacyRoamLock = null;
    for (const key of ['auto', 'qauto', 'itemAuto', 'roamLock']) store.del(key);
    try { if (!isOff()) localStorage.setItem('seal-pc-off', new Date().toISOString()); } catch {}
    try {
      if (NS && ADV() && ownsGameLock()) {
        const backup = store.get(LOOP_KEY, null), loops = backup && loopList(Array.isArray(backup) ? backup : backup.loops);
        if (!loops || !backupFits(backup, ADV().loops || []) || setLoops(loops)) store.del(LOOP_KEY);
      }
    } catch {}
    while (cleanups.length) { try { cleanups.pop()(); } catch {} }
    offNotice();
    const root = document.getElementById('app');
    let notice = document.getElementById('seal-pc-off-notice');
    const now = Date.now(), until = Number(notice?.dataset?.until);
    const delay = Number.isFinite(until) && until >= now && until <= now + 300000 ? until - now : randInt(120000, 300000);
    if (root && !notice) {
      notice = document.createElement('div');
      notice.id = 'seal-pc-off-notice';
      notice.dataset.until = String(now + delay);
      notice.setAttribute('role', 'status');
      notice.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:10001;max-width:320px;padding:16px;border:1px solid #9aa3bb;border-radius:12px;background:#1c2030;color:#eef1f8;font:14px/1.5 system-ui';
      notice.textContent = '收到服务器警告，插件已停用，不再自动操作。请在脚本管理器里卸载。提示将在 2–5 分钟后关闭；若按图索骥正在运行，届时会刷新页面。 / Server warning: helpers disabled, no more automation. Uninstall them in your userscript manager. This notice closes in 2–5 minutes; Catch Compass, if running, will then reload the page.';
      root.append(notice);
    }
    if (!isOff()) {
      const failed = '插件在当前页面已停止，但停用标记未能保存，不会自动刷新。请在脚本管理器里卸载；无法保证刷新后仍停用。 / Helpers stopped in this page, but the off flag could not be saved. No automatic reload. Uninstall them in your userscript manager; staying disabled after a reload cannot be guaranteed.';
      console.warn('[Catch Compass] ' + failed);
      if (notice) notice.textContent = failed;
    }
    setTimeout(() => {
      // Keep a storage-failure notice visible; without a flag a reload could restart the helper.
      if (!isOff()) return;
      notice?.remove();
      if (ownsGameLock()) { try { location.reload(); } catch {} }
    }, delay);
  }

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
    // The game's boot script lists its language files; fetch one only from the game's own origin
    const src = window.LANG_FILES?.[key]?.[0];
    let url = null;
    try { url = typeof src === 'string' ? new URL(src, location.href) : null; } catch {}
    if (!url || url.origin !== location.origin) return Promise.resolve();   // list not on the page yet; a later render tries again
    return (loading[l] = (async () => {
      const txt = await fetch(url.href).then((r) => r.text());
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
      nameDict[l] = out;
      try { localStorage.setItem('eggq-names-' + key, JSON.stringify(out)); } catch {}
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
  const spr = (id, w = 30, h = 26) => (Number.isInteger(+id) && +id > 0 ? `<img data-spr="assets/pokemon/${+id}.png" data-w="${w}" data-h="${h}" alt="">` : '');

  // ---------- UI ----------
  const ICON = { ball: 'assets/items/poke-ball.png' };
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:10px;border:1px solid #333a52;background:#1c2030;cursor:pointer;display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.4)}
#cc-btn:hover{border-color:#f4c430}
#cc-btn:focus-visible{outline:2px solid #f4c430;outline-offset:2px}
#cc-btn>img{width:30px;height:30px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:10px;height:10px;border-radius:50%;background:#4cc96a;border:2px solid #141826}
#cc-panel{position:fixed;right:76px;bottom:76px;z-index:99999;width:356px;height:480px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:#141826;color:#eef1f8;border:1px solid #333a52;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.5);font:13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible{outline:2px solid #f4c430;outline-offset:1px}
#cc-panel .cc-head{display:flex;align-items:center;gap:3px;height:38px;padding:0 6px;border-bottom:1px solid #333a52;cursor:move;user-select:none}
#cc-panel .cc-head>img{width:20px;height:20px}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-head button{background:none;border:0;color:#9aa3bb;font:600 12px/1 system-ui;padding:6px 4px;cursor:pointer;white-space:nowrap}
#cc-panel .cc-head button.cc-sel{color:#eef1f8;box-shadow:inset 0 -2px 0 #f4c430}
#cc-panel .cc-head .cc-x{font-size:15px;margin-left:2px}
#cc-panel .cc-sec{padding:8px 10px;border-bottom:1px solid #252a3d}
#cc-panel .cc-head,#cc-panel .cc-qtop,#cc-panel .cc-dextop,#cc-panel .cc-foot{flex:none}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:#333a52 transparent}
#cc-panel .cc-body>.cc-sec:last-child{border-bottom:0}
#cc-panel .cc-where{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#cc-panel .cc-ch{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-stepn{font:18px/1 "Jersey 10",system-ui;color:#c3c9d8;white-space:nowrap}
#cc-panel .cc-cond{display:flex;gap:14px;margin-top:4px;font-size:12px;color:#c3c9d8}
#cc-panel .cc-label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:#9aa3bb;margin-bottom:4px}
#cc-panel .cc-acts{display:flex;flex-wrap:wrap;gap:6px 10px}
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
#cc-panel .cc-preview{margin-top:10px;border-top:1px solid #252a3d;padding-top:7px}
#cc-panel .cc-preview-toggle{display:flex;justify-content:space-between;width:100%;padding:0;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-preview-note{font-size:11px;color:#9aa3bb;margin:5px 0}
#cc-panel .cc-preview-row{display:grid;grid-template-columns:24px 1fr;gap:6px;padding:5px 0;border-top:1px solid #252a3d}
#cc-panel .cc-preview-row>span{color:#9aa3bb}
#cc-panel .cc-preview-meta{font-size:11px;color:#9aa3bb}
#cc-panel .cc-preview-mons{display:flex;flex-wrap:wrap;gap:4px 10px}
#cc-panel .cc-preview-mon{display:inline-flex;align-items:center;gap:4px;min-height:26px}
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
#cc-panel .cc-radd{padding:4px 9px;border:1px solid #333a52;border-radius:6px;background:#141826;color:#eef1f8;font-size:12px;cursor:pointer;white-space:nowrap}
#cc-panel .cc-radd:hover{border-color:#f4c430}
#cc-panel .cc-radd.cc-in{border-color:#f4c430;color:#f4c430}
#cc-panel .cc-dextop{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid #252a3d}
#cc-panel .cc-dextop[hidden]{display:none}
#cc-panel .cc-dextop select{min-width:0;flex:1;width:50%;background:#1c2030;color:#eef1f8;border:1px solid #333a52;border-radius:5px;padding:5px;font:12px system-ui}
#cc-panel .cc-radd:disabled{opacity:.5;cursor:default}
#cc-panel .cc-dexrow .cc-qn small{white-space:normal;overflow-wrap:anywhere}
#cc-panel .cc-dexnote{font-size:11px;color:#9aa3bb;margin:6px 0}
#cc-panel .cc-dexpages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px}
#cc-panel .cc-foot{padding:8px 10px;display:flex;flex-direction:column;gap:6px;border-top:1px solid #333a52}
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
#cc-panel .cc-stat{font-size:11px;color:#9aa3bb;min-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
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
<button data-tab="chapter" data-t="tabChapter"></button><button data-tab="queue" data-t="tabQueue"></button><button data-tab="dex" data-t="tabDex"></button><button data-tab="roam" data-t="tabRoam"></button><span class="cc-gap"></span>
<button data-l="zh">中</button><button data-l="en">EN</button><button class="cc-x" data-x aria-label="close">✕</button></div>
<div class="cc-qtop" data-for="queue"><input class="cc-search" type="search" autocomplete="off"><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><select data-dex-scope></select><select data-dex-filter></select></div>
<div class="cc-body"></div>
<div class="cc-foot">
  <label class="cc-line" data-for="chapter" data-autorow><span data-t="auto"></span><span class="cc-switch"><input type="checkbox" data-auto><i></i></span></label>
  <label class="cc-line" data-for="chapter" data-itemrow><span data-t="itemAuto"></span><span class="cc-switch"><input type="checkbox" data-itemauto><i></i></span></label>
  <label class="cc-line" data-for="queue"><span data-t="qAuto"></span><span class="cc-switch"><input type="checkbox" data-qauto><i></i></span></label>
  <div class="cc-line" data-extra><span data-t="extra"></span><input class="cc-num" type="number" min="0" max="20" data-min>
  <span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></div>
  <div class="cc-stat"></div>
</div>`;
    root.append(btn, panel);
    cleanups.push(() => { style.remove(); btn.remove(); panel.remove(); toastEl?.remove(); document.querySelectorAll('.dexcard .cc-dexadd').forEach((b) => b.remove()); });
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    els.auto = panel.querySelector('[data-auto]');
    els.autoRow = panel.querySelector('[data-autorow]');
    els.qauto = panel.querySelector('[data-qauto]');
    els.itemAuto = panel.querySelector('[data-itemauto]');
    els.itemRow = panel.querySelector('[data-itemrow]');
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
    cleanups.push(() => removeEventListener('resize', keepOnScreen));
    panel.addEventListener('mousedown', toFront);
    const setOpen = (on) => { panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront(); render(true); keepOnScreen(); };
    btn.onclick = () => setOpen(!panel.classList.contains('cc-open'));
    panel.querySelector('[data-x]').onclick = () => setOpen(false);
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true); loadNames(lang).then(() => render(true));
    }));
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; store.set('tab', tab); body.scrollTop = 0; render(true); }));
    panel.querySelector('[data-dex-scope]').addEventListener('change', (e) => { dexScope = e.target.value; dexPage = 0; body.scrollTop = 0; render(true); });
    panel.querySelector('[data-dex-filter]').addEventListener('change', (e) => { dexFilter = e.target.value; dexPage = 0; body.scrollTop = 0; render(true); });

    body.addEventListener('click', (e) => {
      const add = e.target.closest('[data-dex-add]');
      if (add) { const id = +add.dataset.dexAdd; if (missingDex().some((r) => r.add === id)) addToQueue(id); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); body.scrollTop = 0; render(true); return; }
      if (e.target.closest('[data-preview-toggle]')) { previewOpen = !previewOpen; store.set('previewOpen', previewOpen); render(true); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'clear') { cancelQueued(); picks.clear(); emptyRuns = 0; pausedByGuard = false; store.set('picks', []); }
        if (act.dataset.act === 'cleardone') { queue = queue.filter((e) => !isDone(e)); saveQueue(); }
        if (act.dataset.act === 'sortqueue') { sortQueue(); notice = T().qSorted; noticeAt = Date.now(); }
        if (act.dataset.act === 'uselower') { const n = useLowerForms(); notice = T().qLowered(n); noticeAt = Date.now(); }
        if (act.dataset.act === 'dexbulk') {
          const n = enqueue(missingDex().filter((r) => r.add != null && !r.queued).map((r) => r.add));
          notice = T().dexAdded(n); noticeAt = Date.now();
        }
        tick(true);
        return;
      }
      const rq = e.target.closest('[data-rq]');
      if (rq) { toggleQueue(+rq.dataset.rq); return; }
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

    // Target and item replays are exclusive: turning one on turns the other off
    els.auto.addEventListener('change', () => {
      auto = els.auto.checked; cancelQueued(); pausedByGuard = false; emptyRuns = 0;
      if (auto) { notice = ''; itemAuto = false; store.set('itemAuto', false); }
      store.set('auto', auto); syncControls(); tick(true);
    });
    els.itemAuto.addEventListener('change', () => {
      itemAuto = els.itemAuto.checked; cancelQueued(); itemEmpty = null;
      if (itemAuto) { notice = ''; auto = false; store.set('auto', false); }
      store.set('itemAuto', itemAuto); syncControls(); tick(true);
    });
    els.qauto.addEventListener('change', () => { qauto = els.qauto.checked; cancelQueued(); emptyRuns = 0; queueEmpty = null; zoneLost.clear(); notice = ''; store.set('qauto', qauto); syncControls(); tick(true); });
    const clampNum = (el) => clampExtra(el.value, 0);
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
    els.itemAuto.checked = itemAuto;
    els.itemAuto.disabled = qauto;
    els.itemRow.classList.toggle('cc-dis', qauto);
    els.qauto.checked = qauto;
    btn.classList.toggle('cc-on', auto || qauto || itemAuto);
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
      sugEl.innerHTML = hits.map((id) => `<button class="cc-sug" data-add="${id}"><span class="cc-sp">${spr(id, 26, 22)}</span>${nameOf(id)}<small>${inQueue(id) ? T().dexIn : inDex(id) ? T().dexHeld : NS.Game.S.dex?.[id] ? T().dexLost : ''}</small></button>`).join('');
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
  function addToQueue(id) { enqueue([id]); tick(true); }
  function toggleQueue(id) {
    if (inQueue(id)) queue = queue.filter((e) => e.id !== id); else { addToQueue(id); return; }
    saveQueue();
    spotCache.stamp = '';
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
    const inQ = !!NS && !!ADV() && inQueue(+b.dataset.id);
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
    const observer = new MutationObserver(() => { if (!dexRaf) dexRaf = requestAnimationFrame(decorateDex); });
    observer.observe(document.body, { childList: true, subtree: true });
    cleanups.push(() => { observer.disconnect(); cancelAnimationFrame(dexRaf); });
  }

  // ---------- Rendering ----------
  // A spot's place: a fixed encounter also names its spot on the chapter's path
  const spotWhere = (s) => (s.st ? `${placeName(s.ch)} · ${tr(s.st.name)} · ${T().types.static}` : placeName(s.ch));
  // What a fixed encounter still waits for: items, registrations or an earlier story event
  const reqText = (req) => req.map((q) => (q.item ? T().reqItem(itemName(q.item), q.have, q.need)
    : q.caught ? (q.caught.length === 1 ? T().reqFirst(rawName(q.caught[0])) : T().reqCaught(q.have, q.need)) : T().reqAfter)).join(' · ');
  // What a legend zone waits for, in the game's own words where it has them
  function zoneStateText(z, id) {
    const t = T();
    if (z.spent) return t.zoneSpent;
    if (z.lost) return t.zoneLost;
    try {
      if (z.state === 'open') return z.foe === id ? t.zoneOpen : t.zoneForm(rawName(z.foe));
      if (z.state === 'closed') return LZ().whenText(z.zone);
      if (z.state === 'locked') { const p = LZ().progress(z.zone); return p.need > 1 ? `${p.text} ${p.have}/${p.need}` : p.text; }
    } catch {}
    return z.state === 'sealed' ? t.zoneSealed : z.state === 'wait' ? t.zoneWait : t.dexWait;
  }
  // Each method has its own line of restrictions; one-time and starter choices are never presented as repeatable.
  function howText(list) {
    const t = T();
    if (!list.length) return t.dexNoRoute;
    return list.map((h) => {
      const notes = [];
      if (h.choices?.length > 1) notes.push(h.k === 'egg' ? t.howRandom(h.choices.length) : t.howChoice(h.choices.length));
      else if (h.once || h.trade) notes.push(t.howOnce);
      if (h.starter?.length) notes.push(t.howStarter(h.starter.map(rawName).join(' / ')));
      if (h.badge && h.k !== 'drop') notes.push(t.howAfter(tr(h.badge)));
      if (h.done) notes.push(t.howDone);
      else if (h.blocked) notes.push(t.howBlocked);
      else if (h.locked && h.k !== 'later') notes.push(t.howLocked);
      return [howMethodText(h), ...notes].join(' · ');
    }).join('； ');
  }
  function howMethodText(h) {
    const t = T(), at = () => `${placeName(h.ch)} · ${tr(h.s.name)}`;
    switch (h?.k) {
      case 'later': return t.howLater(at() + (h.s.kind === 'static' ? ` · ${t.types.static}` : ''));
      case 'gift': return t.howGift(at());
      case 'egg': return t.howEgg(at());
      case 'fossil': return t.howFossil(itemName(h.item), at());
      case 'drop': return t.howDrop(at(), [h.e.badge && t.howAfter(tr(h.e.badge)), h.e.eggs && t.howEggs(h.e.eggs), h.e.skies?.map((k) => cond(k).name).join(' / ')].filter(Boolean).join(' · '));
      case 'trade': return t.howTrade(tr(h.place), rawName(h.give));
      case 'casino': return t.howCasino(tr(h.name), h.price);
      case 'lays': return t.howLays(rawName(h.from));
      case 'family': return t.howFamily(rawName(h.from));
      case 'honey': return t.howHoney;
      case 'daily': return t.howDaily;
      case 'hatch': return t.howHatch(rawName(h.base), h.weather.map((k) => cond(k).name).join(' / '));
      case 'plate': return t.howPlate(tr(NS.CONFIG?.UNDERGROUND?.LOOT?.PLATES?.[h.plate] || h.plate));
      case 'boss': return t.howBoss;
      case 'unique': return t.howUnique;
      case 'evolve': return t.dexEvolve(rawName(h.from));
      default: return t.dexNoRoute;
    }
  }
  const monCell = (s, targets) => {
    const tgt = targets.has(s.id), got = caughtHere(s.id);
    const w = !s.on && s.when.size ? [...s.when].map((k) => cond(k).icon).join('') : '';
    const ph = s.ph ? ` · ${T().phenom} · ${T().phKinds[s.ph] || s.ph} · ${T().rare}` : s.st ? ` · ${T().types.static}` : '';
    const tip = `${nameOf(s.id)} · ${got ? T().caught : T().uncaught}${ph}${w ? ' · ' + [...s.when].map((k) => cond(k).name).join(' / ') : ''}${tgt ? ' · ' + T().target : ''}`;
    return `<button class="cc-mon${tgt ? ' cc-tgt' : ''}${got ? ' cc-got' : ' cc-new'}" data-id="${s.id}" title="${esc(tip)}">${spr(s.id)}${phIcon(s.ph, 'cc-ph')}${w ? `<span class="cc-w">${w}</span>` : ''}</button>`;
  };

  // What automation follows in the current chapter; with nothing running, what the open tab is about.
  // Every tab draws the same run card against these targets.
  function huntFocus() {
    const ch = ADV().chapter, mode = autoMode();
    // Item replay marks item steps; the Pokémon grid keeps showing the chapter targets
    if (mode === 'items') return { kind: 'items', targets: picks, active: true };
    if (mode === 'queue' || (!mode && tab === 'queue')) {
      const plan = queuePlan();
      return { kind: 'queue', targets: queueTargetsIn(plan, ch), active: mode === 'queue', lead: mode === 'queue' ? plan.pick?.id ?? null : null };
    }
    if (!mode && tab === 'roam') {
      // Roamers staying here, plus any the game already placed on this run before it moved away
      const here = roamList().filter((x) => roamChapter(x.id) === ch).map((x) => x.id);
      const placed = (ADV().nodes || []).map((n) => n.roamer).filter((id) => id && roamFree(id));
      return { kind: 'roam', targets: new Set([...here, ...placed]), active: false };
    }
    return { kind: 'chapter', targets: picks, active: mode === 'chapter' };
  }
  function roamAwayText(id) {
    const ch = roamChapter(id);
    return ch == null ? T().roamMoving : T().roamAway(rawName(id), placeName(ch));
  }
  function previewHTML() {
    const t = T();
    const head = `<button class="cc-preview-toggle" data-preview-toggle aria-expanded="${previewOpen}"><b>${t.preview}</b><span>${previewOpen ? t.previewHide : t.previewShow}</span></button>`;
    if (!previewOpen) return `<div class="cc-preview">${head}</div>`;
    const rows = encounterPreview().map((r) => {
      const label = r.kind === 'known' ? t.previewKnown : r.kind === 'guess' ? t.previewGuess : t.previewUnknown;
      const entries = r.entries.map((e) => `<span class="cc-preview-mon">${spr(e.id, 24, 22)}${esc(rawName(e.id))}${r.entries.length > 1 ? ` <span class="cc-dim">${(e.p * 100).toFixed(1)}%</span>` : ''}</span>`).join('');
      return `<div class="cc-preview-row"><span>${r.step}</span><div><div class="cc-preview-meta">${label}${Number.isFinite(r.level) ? ` · ${t.previewLevel(r.level)}` : ''}</div><div class="cc-preview-mons">${entries}</div></div></div>`;
    }).join('');
    return `<div class="cc-preview">${head}<div class="cc-preview-note">${t.previewNote}</div>${rows || `<div class="cc-preview-note">${t.previewEmpty}</div>`}</div>`;
  }

  // Where you are, this run's route with its targets, and where it replays
  function runCard(species, focus) {
    const t = T(), adv = ADV(), ch = adv.chapter;
    if (special(adv)) return `<div class="cc-sec cc-empty">${t.special}</div>`;
    const { kind, targets, active } = focus;
    const r = runInfo(targets);
    const items = kind === 'items' ? itemRun() : null;
    const roamHere = [...targets].some((id) => isRoamer(id) && roamChapter(id) === ch);
    const targetNow = r.last >= 0 || roamHere || species.some((s) => s.on && targets.has(s.id));
    let phase = null;
    try { const p = NS.DAYTIME.phase(); phase = { icon: p.icon, name: tr(p.name) }; } catch {}
    const wKey = weatherAt(r.nodes[r.cur], ch);
    let indoor = false;
    try { indoor = !!NS.DAYTIME.indoorNode(r.nodes[r.cur]); } catch {}
    const weather = wKey ? weatherInfo(wKey) : null;
    const end = items ? (active && items.last >= 0 ? items.last : -2) : active && targetNow ? replayAt(r) : -2;
    const cells = r.nodes.map((n, i) => {
      const catchable = CATCH_TYPES.has(n.type) && r.pools[i].some((e) => e.on);
      const hit = items ? n.type === 'item' : r.hits[i].length > 0;
      // A phenomenon shows from the start of the run: wild (bright icon) or an item (faded icon)
      const ph = typeof n.phenom === 'string' && n.phenom ? n.phenom : null;
      const cls = `cc-n${catchable ? ' cc-catch' : ''}${hit ? ' cc-hit' : ''}${i < r.cur ? ' cc-past' : ''}${i === r.cur ? ' cc-cur' : ''}${i === end ? ' cc-end' : ''}`;
      // A free roamer is the node's only encounter, so its label already names any hit
      const roam = n.roamer && roamFree(n.roamer) ? ` · ${t.roamHere} · ${rawName(n.roamer)}` : '';
      const tip = `${i + 1} · ${tr(n.name || '')} · ${t.types[n.type] || n.type}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam && !items ? ' · ' + r.hits[i].map(nameOf).join(', ') : ''}${i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" title="${esc(tip)}">${i + 1}${ph ? phIcon(ph, n.type === 'wild' ? 'cc-phi' : 'cc-phi cc-phx') : ''}</span>`;
    }).join('');
    // Name the species the hunt is about (the queue's current pick, or the only target), so the line reads
    // "Suicune at step 6" even when other targets share the run
    const solo = targets.size === 1 ? [...targets][0] : null;
    const lead = focus.lead ?? solo;
    const leadAt = lead == null ? -1 : r.hits.reduce((a, h, i) => (h.includes(lead) ? i : a), -1);
    let sum;
    if (items) {
      const left = items.last - r.cur;
      sum = !itemRoutes(ch).length ? t.itemNoRoute : items.last < 0 ? t.itemNone : left < 0 ? t.itemDone
        : `<b>${left === 0 ? t.itemHere : t.itemLast(items.last + 1, left)}</b>${end >= r.cur ? `<span class="cc-dim"> · ${t.replayAfter(end + 1)}</span>` : ''}`;
    } else if (!targets.size) sum = kind === 'queue' ? t.qNoneHere : kind === 'roam' ? t.roamNoneHere : tab === 'chapter' ? t.noPicks : t.noTargets;
    else if (!targetNow) sum = solo != null && isRoamer(solo) ? esc(roamAwayText(solo)) : t.noneChapter;
    else if (r.last < 0) sum = solo != null && isRoamer(solo) ? t.roamNotRun(nameOf(solo)) : onlyPhenom(species, targets) ? t.noPhenom : t.noneAhead;
    else if (r.last < r.cur) sum = t.noneAhead;
    else {
      const named = leadAt >= r.cur, at = named ? leadAt : r.last, left = at - r.cur, name = named ? nameOf(lead) : null;
      sum = `<b>${left === 0 ? (name ? t.hereName(name) : t.lastHere) : name ? t.atName(name, at + 1, left) : t.last(at + 1, left)}</b>`;
      if (end >= r.cur) sum += `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, r.nodes.length - 1) + 1)}</span>`;
    }
    return `<div class="cc-sec cc-run"><div class="cc-where"><span class="cc-ch">${esc(chapterName(ch))}</span><span class="cc-stepn">${t.step(r.cur + 1, r.nodes.length)}</span></div>
<div class="cc-cond">${phase ? `<span>${phase.icon} ${esc(phase.name)}</span>` : ''}<span>${weather ? `${weather.icon} ${esc(weather.name)}` : indoor ? t.indoor : t.clear}</span></div>
<div class="cc-route">${cells}</div><div class="cc-sum">${sum}</div>${previewHTML()}</div>`;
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
    const pick = qauto ? plan.pick : null;
    const rows = queue.map((e, qi) => {
      const id = e.id;
      let line, cls = '', tip = `${regionName(e.reg)} · ${t.drag}`;
      if (isDone(e)) { line = '<small>✓</small>'; cls = ' cc-done'; tip = `${regionName(e.reg)} · ${t.qDone}`; }
      else if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
      else if (zoneFor(id)) {
        // A legend zone: where it is and what the game says it waits for
        const z = zoneInfo(id), where = zoneName(z.zone);
        if (pick && pick.id === id && pick.reg === e.reg) {
          line = `<small class="cc-hunt">▶ ${esc(where)}</small>`; cls = ' cc-active';
          tip = ownZone(ADV()) ? t.qZoneIn(rawName(id), where) : t.qZoneGo(rawName(id), where);
        } else {
          const state = zoneStateText(z, id);
          line = `<small${z.open ? ' class="cc-ok"' : ''}>${esc(where)} · ${esc(state)}</small>`; tip = `${t.dexZone(where)} · ${state}`;
        }
      }
      else {
        const spots = plan.idx.get(qKey(e)) || [];
        const on = spots.filter((r) => r.on).sort((a, b) => spotRate(b) - spotRate(a));
        if (pick && pick.id === id && pick.reg === e.reg) {
          const sp = spots.find((r) => r.ch === pick.ch), where = pick.ch == null ? t.roamMoving : sp ? spotWhere(sp) : placeName(pick.ch);
          line = `<small class="cc-hunt">▶ ${phIcon(pick.ph)}${esc(where)}</small>`; cls = ' cc-active';
          tip = (pick.ph ? t.qPhenom(t.phKinds[pick.ph] || pick.ph, where) : pick.ch == null ? t.qRoamMoving(rawName(id)) : t.qActive(where)) + rateText(sp);
        }
        else if (on.length) {
          const where = spotWhere(on[0]);
          line = `<small class="cc-ok">${phIcon(on[0].ph)}${esc(where)}</small>`;
          tip = (on[0].ph ? t.qPhenom(t.phKinds[on[0].ph] || on[0].ph, where) : t.qNow(where)) + rateText(on[0]);
        }
        else if (spots.length) {
          // Not now: the spot where it comes first within 24 hours, and from when; else what a fixed encounter waits for
          const next = entryNext(e, spots), sp = next?.spot || spots.find((s) => !s.req) || spots[0], where = spotWhere(sp), at = next ? fmtAt(next.at) : '';
          if (!next && sp.req) { const need = reqText(sp.req); line = `<small>${esc(need)} · ${esc(where)}</small>`; tip = `${need} · ${where}`; }
          else {
            const need = [...sp.when].map((k) => cond(k).name).join(' / ');
            line = `<small>${phIcon(sp.ph)}${[...sp.when].map((k) => cond(k).icon).join('')} ${esc(where)}${at ? ` · ${esc(at)}` : ''}</small>`;
            tip = next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotSoon}`;
          }
        } else if (isRoamer(id) && roamInfo(id).unlocked) { line = `<small>${t.roamMoving}</small>`; tip = t.roamMoving; }
        else { line = '<small>—</small>'; tip = t.qNowhere; }
      }
      return `<li class="cc-qi${cls}" draggable="true" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">⋮⋮</span><span class="cc-sp">${spr(id, 30, 28)}</span>
<span class="cc-qn"><b>${nameOf(id)}</b>${line}</span><button class="cc-qx" data-qdel="${qi}" aria-label="remove">✕</button></li>`;
    }).join('');
    const doneCount = queue.filter(isDone).length, lowerCount = queue.filter((e) => lowerFor(e) != null).length;
    return `<div class="cc-sec cc-acts"><button data-act="sortqueue" title="${esc(t.qSortTip)}">${t.qSort}</button>${lowerCount ? `<button data-act="uselower" title="${esc(t.qLowerTip)}">${t.qLower(lowerCount)}</button>` : ''}${doneCount ? `<button data-act="cleardone">${t.qClearDone}</button>` : ''}</div>` + card + `<div class="cc-sec"><ol class="cc-q">${rows}</ol></div>`;
  }

  function roamHTML() {
    const t = T(), list = roamList();
    const card = runCard(speciesHere(), huntFocus());
    if (!list.length) return card + `<div class="cc-sec cc-empty">${t.roamNone}</div>`;
    const now = gameNow();
    // The queue hunts roamers like any other entry; this tab shows where they are and adds them to it
    const hunting = qauto ? queuePlan().pick?.id : null;
    const rows = list.map((r) => {
      const reg = r.regions[0] || '', queued = inQueue(r.id), active = hunting === r.id;
      let line, cls = active ? ' cc-active' : '';
      if (r.caught) { line = '✓'; cls += ' cc-done'; }
      else if (!r.at || r.at.until <= now || !Number.isInteger(r.at.ch)) line = t.roamMoving;
      else line = t.roamAt(placeName(r.at.ch), Math.max(1, Math.ceil((r.at.until - now) / 60000)));
      const btn = r.caught ? '' : `<button class="cc-radd${queued ? ' cc-in' : ''}" data-rq="${r.id}">${queued ? t.dexIn : t.dexAdd}</button>`;
      return `<li class="cc-qi cc-ri${cls}"><span class="cc-sp">${spr(r.id, 30, 28)}</span><span class="cc-qn"><b>${nameOf(r.id)}</b><small${active ? ' class="cc-hunt"' : ''}>${active ? '▶ ' : ''}${esc(line)}</small></span>${btn}</li>`;
    }).join('');
    return card + `<div class="cc-sec"><ol class="cc-q">${rows}</ol></div>`;
  }

  function dexControls() {
    const t = T(), scope = panel.querySelector('[data-dex-scope]'), filter = panel.querySelector('[data-dex-filter]');
    const regions = (NS?.STORY?.REGIONS || []).filter((r) => r.dex && ADV() && regionOpen(r.key));
    if (!['current', 'open', ...regions.map((r) => r.key)].includes(dexScope)) dexScope = 'current';
    const options = [['current', t.dexCurrent], ['open', t.dexOpen], ...regions.map((r) => [r.key, regionName(r.key)])];
    const html = options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('');
    if (scope.innerHTML !== html) scope.innerHTML = html;
    scope.value = dexScope; scope.setAttribute('aria-label', t.dexScope);
    const filters = [['all', t.dexMissing], ['lost', t.dexLost], ['never', t.dexNever]].map(([v, label]) => `<option value="${v}">${label}</option>`).join('');
    if (filter.innerHTML !== filters) filter.innerHTML = filters;
    filter.value = dexFilter; filter.setAttribute('aria-label', t.dexFilter);
  }
  function missingDexHTML() {
    const t = T(), rows = missingDex(), addable = new Set(rows.filter((r) => r.add != null && !r.queued).map((r) => r.add)).size;
    const pages = Math.max(1, Math.ceil(rows.length / 30));
    dexPage = Math.min(dexPage, pages - 1);
    const list = rows.slice(dexPage * 30, (dexPage + 1) * 30).map((r) => {
      let source;
      if (r.plan) { const own = ownedLower(r.id); source = t.dexVia(rawName(r.plan.from), evolveHow(r.plan.steps), own != null ? rawName(own) : ''); }
      else if (r.roamerCaught) source = t.dexRoamDone;
      else if (r.zone) source = `${t.dexZone(zoneName(r.zone.zone))} · ${zoneStateText(r.zone, r.id)}`;
      else if (r.spot) source = spotWhere(r.spot) + (r.spot.on ? rateText(r.spot) : ` · ${r.spot.req ? reqText(r.spot.req) : [...r.spot.when].map((k) => cond(k).name).join(' / ') || t.dexWait}`);
      else if (r.huntable) source = t.roamMoving;
      else source = howText(howOf(r.id));
      return `<li class="cc-qi cc-ri cc-dexrow" data-dex-id="${r.id}"><span class="cc-sp">${spr(r.id, 30, 28)}</span><span class="cc-qn"><b>#${r.id} ${nameOf(r.id)}</b><small>${r.lost ? t.dexLost : t.dexNever}</small><small>${esc(source)}</small></span>${r.add != null ? `<button class="cc-radd${r.queued ? ' cc-in' : ''}" data-dex-add="${r.add}"${r.queued ? ' disabled' : ''}>${r.queued ? t.dexIn : r.plan ? t.dexAddBase : t.dexAdd}</button>` : ''}</li>`;
    }).join('');
    return `<div class="cc-sec"><b>${t.dexSummary(rows.length, rows.filter((r) => !r.plan && r.huntable).length, rows.filter((r) => r.plan).length)}</b><p class="cc-dexnote">${t.dexNote}</p><button class="cc-radd" data-act="dexbulk"${addable ? '' : ' disabled'}>${t.dexBulk(addable)}</button></div><div class="cc-sec"><ol class="cc-q">${list}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pages > 1 ? `<div class="cc-dexpages"><button class="cc-radd" data-dex-page="-1"${dexPage ? '' : ' disabled'}>${t.dexPrev}</button><span>${t.dexPage(dexPage + 1, pages)}</span><button class="cc-radd" data-dex-page="1"${dexPage < pages - 1 ? '' : ' disabled'}>${t.dexNext}</button></div>` : ''}</div>`;
  }

  let lastHtml = '';
  function render(force) {
    if (off) return;
    if (!panel) return;
    const t = T();
    // The name stays in the icon tooltip so the four tabs fit the fixed-width panel.
    panel.querySelector('.cc-head > img').title = t.title;
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.l === lang));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.tab === tab));
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== tab; });
    if (qauto) els.autoRow.hidden = els.itemRow.hidden = true;
    if (tab === 'dex') dexControls();
    searchEl.placeholder = t.qSearch;
    els.extra.style.opacity = auto || qauto ? '1' : '.5';
    const fresh = notice && Date.now() - noticeAt < 20000;
    const stat = (fresh && notice) || status || (replays ? t.restarted(replays) : '');
    statEl.textContent = stat;
    statEl.title = stat;   // one line in the footer; the full text on hover
    statEl.classList.toggle('cc-gold', !!fresh);
    syncControls();
    if (!panel.classList.contains('cc-open') || dragging != null) return;
    if (!nameDict[lang]) loadNames(lang).then(() => { if (nameDict[lang]) render(true); });

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else html = tab === 'queue' ? queueHTML() : tab === 'dex' ? missingDexHTML() : tab === 'roam' ? roamHTML() : chapterHTML();
    if (force || html !== lastHtml) { body.innerHTML = html; lastHtml = html; hydrate(body); }
  }

  function tick(force) {
    if (off) return;
    if (isOff() || warned()) { shutDown(); return; }
    if (!ownsGameLock()) { cancelQueued(); render(force === true); return; }
    status = '';
    if (NS && ADV() && NS.STORY?.CHAPTERS) {
      normQueue();
      if (!document.hidden && !restoring && store.get(LOOP_KEY, null)) restoreLoops();
      if (restoring) { render(force === true); return; }
      if (document.hidden) { render(force === true); return; }   // the game is paused; onHide hands over to its own loop
      try {
        const mode = autoMode();
        if (mode === 'queue') queueTick();
        else if (mode === 'items') itemTick();
        else if (mode === 'chapter') {
          const adv = ADV();
          const species = special(adv) ? [] : chapterSpecies(adv.chapter);
          const r = runInfo(picks);
          chapterTick({ ...r, special: special(adv), targetNow: species.some((s) => s.on && picks.has(s.id)), phOnly: onlyPhenom(species, picks), chance: pickChance(species, picks) });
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
      const timers = [setInterval(tick, 2000), setInterval(() => { if (NS && !off) checkCatch(); }, 700)];
      cleanups.push(() => timers.forEach((t) => clearInterval(t)));
      tick(true);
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
