// ==UserScript==
// @name         PokeCatch Tools
// @name:zh-CN   PokeCatch 工具箱
// @namespace    seal.pokecatch.catchcompass
// @version      5.13.0
// @description  Poke'Catch toolbox: what each chapter lets you catch now and has given you so far, a full Pokédex with every source, a hunting queue that travels and replays on its own, the next wild shiny and steering it to a target, the next daycare eggs, the Game Corner slot results and what the pachinko's middle hole gives next, what each Underground expedition brings with each tunnel's best teams and a mining record, your odds in legend, Elite and gym fights with the best team from your PC, and today's raid with its allies, Arceus, the Pokéblock boss, the Candy Factory and the Battle Tower worked out.
// @description:zh-CN  Poke'Catch 工具箱：本章能抓什么、挂图拿到了什么、完整图鉴和获取途径、自动跑图的捕捉队列、下一只野生异色和卡异色、培育屋接下来的蛋、游戏城老虎机结果和弹珠台中间洞的奖品预测、地下通道每次探险的奖励、每条通道的推荐队伍和挖矿记录、传说/精英/道馆对战的胜率和 PC 里的最佳队伍，以及今日团体战（连同同伴）、阿尔宙斯、宝可方块首领、糖果工厂和对战塔的模拟。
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
  // Start only when the game's main script is inserted under the verified BUILD, before it executes.
  // BUILD and URL are deployment identifiers, not a digest of the response bytes.
  const BUILD = 'ad27572ea1';
  // Each deploy rebuilds the main script under a new name, even when only boot.js settings change: under this BUILD,
  // every bundle seen differed only in its re-obfuscated domain-lock code. So any of the game's own bundles passes.
  const MAIN = /^\/bundle\/app\.[0-9a-f]{10}\.js$/;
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
  const verified = (url, script) => window.BUILD === BUILD && url.origin === GAME_ORIGIN && MAIN.test(url.pathname) &&
    !url.hash && (!url.search || (script && url.search === '?r=' + BUILD));
  const warn = () => console.warn('[PokeCatch Tools / PokeCatch 工具箱] 已停用：游戏构建未验证、加载超时或脚本启动过晚。请更新插件并刷新。Disabled: unverified game build, load timeout or late injection. Update the userscript and reload.');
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
  // Egg Stargazing, now the Eggs tab, stands down when it sees either flag
  const VERSION = '5.13.0';
  window.__pcTools = VERSION;
  window.__eggQuery = true;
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
  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const TEXT = {
    zh: {
      title: 'PokeCatch 工具箱', tabChapter: '本章', tabHunt: '追捕', tabDex: '图鉴', tabShiny: '异色', tabSlots: '游戏城', tabMine: '地下', tabBattle: '对战',
      indoor: '室内', other: '其他时段或天气', uncaught: '未收录', unknown: '无法推算',
      last: (s, n) => `最后目标在第 ${s} 步，还剩 ${n} 步`, lastHere: '本步即最后目标',
      noneAhead: '后续没有目标', noneChapter: '当前时段与天气下本章没有目标', noPicks: '点击宝可梦设为目标',
      autoLabel: '自动', modes: { off: '关', chapter: '目标', items: '道具', queue: '队列' }, modeSteps: (n) => `第${n}步`, modeShiny: '异色定位',
      modeTips: { off: '不自动操作', chapter: '越过本章最后一个目标后重玩', items: '取完本轮道具点后重玩', steps: (n) => `第 ${n} 步后重玩`, queue: '按追捕页的队列跨章节捕捉' },
      stepAutoA: '第', stepAutoB: '步后重玩', setTitle: '设置', setLang: '语言', extra: '重玩前追加', extraUnit: '步',
      setUpd: '自动检查更新', setVer: '版本', updOn: '开', updOff: '关', updLatest: '已是最新', updNotes: '更新内容', updNow: '检查更新', updAsking: '检查中…',
      updChip: (v) => `新版本 ${v}`, updGo: '更新', updTip: (v, cur) => `有新版本 ${v}（当前 ${cur}）：点击打开安装链接，脚本管理器会提示更新`,
      updToast: (v) => `PokeCatch 工具箱有新版本 ${v}：打开面板，点右上角的「新版本 ${v}」即可更新`, updUpToDate: (v) => `已是最新版本 ${v}`, updFail: '检查更新失败，请稍后再试',
      willReplay: (s) => `本轮会在第 ${s} 步之后重玩`, restarted: (n) => `已自动操作 ${n} 次`,
      special: '活动、联盟、塔和传说区域里不计算',
      loading: '等待游戏加载…', noHook: '未能连接游戏，请刷新页面', paused: '连续几轮路线里都没有目标，已暂停自动重玩',
      gamePaused: '游戏已暂停，自动操作等待恢复',
      backTo: (place) => `回到原来的${place}`,
      caught: '已收录', target: '目标', replayAt: '重玩点',
      got: (n) => `抓到了${n}！已关闭自动重玩，游戏会接着往下打`,
      gotPick: (n) => `抓到了${n}！`,
      itemLast: (s, n) => `最后道具点在第 ${s} 步，还剩 ${n} 步`, itemHere: '本步即最后道具点',
      itemNone: '本轮没有道具点', itemDone: '本轮道具点已取完', itemNoRoute: '本章路线没有道具点，不会自动重玩',
      itemPaused: (n) => `连续 ${n} 轮都没有道具点，已暂停自动重玩`,
      types: { wild: '野生', static: '定点', trainer: '训练家', item: '道具', heal: '回复', gym: '道馆', berry: '树果', gift: '礼物', riddle: '碑文' },
      qSearch: '搜索宝可梦加入队列', secQueue: '队列', qEmpty: '队列为空', qCaught: '已全部捕获', qToDex: '去图鉴添加',
      qNow: (c) => `可捕获 · ${c}`, qActive: (c) => `捕捉中 · ${c}`,
      qNeed: (w, c) => `需 ${w} · ${c}`, qNeedAt: (w, c, at) => `需 ${w} · ${c} · 约 ${at} 起`, qNotSoon: '24 小时内条件不满足',
      qNowhere: '已解锁地图中无法捕获', qRegionLocked: (r) => `尚未到达${r}`, tomorrow: '明天',
      qRate: (n, b) => `约 ${n} 场一遇${b ? '（含果子加成）' : ''}`,
      qHunting: (n, c) => `正在抓${n} · ${c}`, qWaitFront: (n) => `推图中，这一轮打完再去抓${n}`,
      qIdle: '队列里暂时没有能抓的，推最新章节中', qIdleNext: (n, at) => `队列里暂时没有能抓的，推最新章节中；${n}预计 ${at} 起能抓`, qAllDone: '队列都抓完了，推最新章节中',
      qCaptureOff: '游戏的自动捕捉没开，抓不到', qGot: (n, k) => `抓到了${n}！队列还剩 ${k} 只`,
      qGotAll: (n) => `抓到了${n}！队列都抓完了，回去推最新章节`,
      dexAdd: '加入', dexAddBase: '加低阶', dexIn: '已加入', cardAdd: '加入队列', cardIn: '已在队列',
      dexScope: '图鉴范围', dexNational: '全国图鉴', dexCurrent: '当前地区', dexOpen: '已开放地区', dexLocked: '未开放', dexFilter: '收录状态',
      dexAll: '全部状态', dexMissing: '缺失', dexHeld: '已拥有', dexLost: '曾有现缺', dexNever: '从未收录', dexApart: '在另一台电脑',
      dexType: '属性', dexAllTypes: '全部属性', dexForms: '形态', dexFormsTip: '包含其他形态', dexSearch: '搜索名称或编号',
      dexOwned: '已拥有', dexListed: (n) => `共 ${n} 种`,
      dexVia: (n, how, own) => `由${n}进化（${how}）${own ? ` · 已有${own}` : ''}`,
      dexNone: '没有符合条件的宝可梦', dexNoRoute: '暂无捕捉来源，特殊途径见游戏图鉴',
      dexEvolve: (n) => `由${n}进化（手动）`,
      dexRoamDone: '已捕获，无法再次追捕', dexWait: '等待条件',
      dexPrev: '上一页', dexNext: '下一页', dexPage: (n, k) => `第 ${n}/${k} 页`, dexCard: '打开游戏图鉴卡片',
      typeNames: { normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰', fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力', bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精' },
      phenom: '现象', rare: '稀有', phKinds: { grass: '摇晃的草丛', dust: '尘土飞扬', shadow: '掠过的影子', ripple: '水面涟漪' },
      noPhenom: '本轮没有能出目标的野生现象', qPhenom: (k, c) => `现象 · ${k} · ${c}`,
      secRoam: '游荡神兽', roamNone: '击败地区冠军后出现', roamAllCaught: '已全部捕获',
      roamAt: (c, m) => `${c} · 约 ${m} 分钟后移动`, roamMoving: '正在换地方…', roamHere: '游荡',
      qRoamMoving: (n) => `${n}正在换地方，等它落脚`,
      noTargets: '未设目标', qNoneHere: '本章暂无可捕获的队列目标',
      roamAway: (n, c) => `${n}在${c}`, roamNotRun: (n) => `本轮路线没有${n}`,
      atName: (n, s, k) => `${n}在第 ${s} 步，还剩 ${k} 步`, hereName: (n) => `${n}在本步`, replayAfter: (s) => `第 ${s} 步后重玩`,
      secMons: '本章宝可梦', nTargets: (n) => `目标 ${n}`,
      drops: '掉落统计', dropsReset: '清零', dropsNone: '暂无',
      dropsTime: '时长', dropsBattles: '战斗', dropsCaught: '抓到', dropsHatched: '孵化', dropsXp: '经验', dropsMoney: '金钱', dropsItems: '道具',
      dropsRate: (n) => `${n}/时`, dropsShiny: (n) => `异色 ${n}`,
      reqItem: (n, a, b) => `需要${n} ${a}/${b}`, reqFirst: (n) => `需先捕获${n}`, reqCaught: (a, b) => `需先收录指定的 ${b} 种（已有 ${a} 种）`, reqAfter: '需先完成前置剧情',
      zoneOpen: '可挑战', zoneForm: (n) => `本周形态：${n}`, zoneSealed: '需先解开地图上的石壁铭文', zoneWait: '本周形态已收录，下周一更换',
      zoneLost: '连输 5 轮已退出；调整队伍后重新开关队列模式再试', dexZone: (z) => `传说区域 · ${z}`,
      qZoneGo: (n, z) => `去传说区域抓${n} · ${z}`, qZoneIn: (n, z) => `传说区域 · ${z} · 游戏会一直重打到抓到${n}`,
      qZoneOut: (n) => `传说区域连输 5 轮，一次都没能对${n}投球，退出`,
      qZoneRemoved: (n) => `${n}已移出队列，退出传说区域`, zoneSpent: '此形态已收录，区域不再开放捕捉',
      howGift: (p) => `剧情赠送 · ${p}`, howEgg: (p) => `剧情赠蛋 · ${p}`, howFossil: (i, p) => `复活${i} · ${p}`,
      howDrop: (p, c) => `路线拾获的蛋 · ${p}${c ? ` · ${c}` : ''}`, howAfter: (b) => `获得${b}后`, howEggs: (n) => `培育屋孵化 ${n} 个蛋`,
      howTrade: (p, n) => `交换 · ${p} · 以${n}交换`, howCasino: (c, n) => `${c} · ${n} 代币`,
      howLays: (n) => `培育屋：${n}产的蛋`, howFamily: (n) => `培育屋：${n}一族产的蛋`, howHatch: (n, w) => `培育屋孵化${n}的蛋 · 孵化时${w}`,
      howHoney: '甜甜蜜树 · 每日更换地点', howDaily: '每日在不同地点出现', howPlate: (p) => `在阿尔宙斯详情页交予${p}`,
      howBoss: '世界 Boss · 每周五', howUnique: '特殊个体，仅限活动或赠送', howLater: (p) => `${p} · 章节未解锁`,
      howOnce: '仅一次', howChoice: (n) => `${n} 选 1，仅一次`, howRandom: (n) => `随机 ${n} 种之一，仅一次`, howDone: '已领取或使用，无法再次获得',
      howStarter: (n) => `初始选择为${n}时`, howBlocked: '不符合当前初始选择', howLocked: '尚未解锁',
      shNextLabel: '下一只野生异色', shToGo: (k) => `还要 ${k} 场`, shOn: (n) => `第 ${n} 场异色正在进行`, shNone: (k) => `之后 ${k} 场野生内没有异色`,
      shEta: (s) => `约 ${s}后`, shPace: (n) => `每小时 ${n} 场`,
      shHM: (h, m) => (h ? `${h} 小时 ${m} 分钟` : `${m} 分钟`),
      shBerryOn: (b, m) => `${b}生效中 · 剩 ${m} 分钟`,
      shBerryNow: '现在使用即可', shBerryAt: (n) => `第 ${n} 场后使用`, shBerryLasts: '当前效果可持续到此',
      shOnlyBerry: (b) => `需${b}生效`, shBerryHave: (b, n) => `${b} ×${n}`,
      shOnlyIn: (regs) => `仅在${regs.join('、')}为异色`, shOnlyRun: (n, regs) => `第 ${n} 场仅在${regs.join('、')}为异色`, shWhenAway: (regs) => `（仅在${regs.join('、')}为异色）`,
      shAwayFirst: (n, k, regs) => `更早的第 ${n} 场仅在${regs.join('、')}为异色，还要 ${k} 场`,
      shEat: (b) => `自动使用${b}`, shEatTip: (b, k) => `需${b}生效才是异色的那一场，到上述时间从游戏「消耗品」使用一颗；速度未知时，在该场前 ${k} 场内使用。当前效果能持续到那一场则不使用`,
      shEatAt: (b, n) => `第 ${n} 场后使用${b}`, shEatLasts: (b, n) => `当前${b}可持续到第 ${n} 场`, shEatSoon: (b, n) => `即将为第 ${n} 场使用${b}`,
      shEatNone: (b) => `${b}已用完`, shEatNoBag: () => '需在冒险页面使用', shEatFailed: (b, n) => `第 ${n} 场使用${b}失败，本场不再尝试`,
      shAhead: (n) => `场后为异色 · 第 ${n} 场`, shNextUp: (n) => `下一场即为异色 · 第 ${n} 场`,
      shAheadBerry: (n, b) => `场后为异色（需${b}生效）· 第 ${n} 场`, shNextUpBerry: (n, b) => `下一场即为异色（需${b}生效）· 第 ${n} 场`, shPlainNext: (n, k, b) => `不使用${b}的下一只：第 ${n} 场，还要 ${k} 场`,
      shSeqLabel: '后续野生异色', shGap: (k) => `间隔 ${k} 场`, shAbout: (s) => `约 ${s}后`,
      shCatchBerry: (b) => `需先使用${b}`, shCatchEat: (b) => `届时自动使用${b}`, shDrawEat: (b) => `选定后届时自动使用${b}`,
      shStepHere: (n, s, k) => (k > 0 ? `第 ${n} 场异色在第 ${s} 步，还剩 ${k} 步` : `第 ${n} 场异色在本步`), shNotRun: (n) => `第 ${n} 场异色不在本轮`, shShiny: '异色',
      shTargets: '异色目标', shSearch: '搜索宝可梦，设为异色目标', shOwned: '已有异色', shAdd: '添加',
      shAuto: '异色定位', shAutoTip: (a, b) => `下一只异色进入 ${a} 场内时，前往能让它落在目标上的章节等待，并在合适时机重开，排在前面的目标优先；需要${b}才能捕获时，届时从游戏「消耗品」使用，选定的宝可梦要吃蕉香果或谜芝果才出现时也一样。捕获由游戏的自动捕捉完成`,
      shAutoPick: '自动选定', shAutoPickTip: (a) => `自动选定：下一只异色进入 ${a} 场内、未选定且异色目标都落不到时，选定「推荐」中攻略名次最高、一球可捕获、不用吃蕉香果或谜芝果的宝可梦。可改选；取消后该场不再自动选定`,
      shCanBe: (n) => `第 ${n} 场可捕获`, shCanBeNone: (n) => `第 ${n} 场在可安排的范围内无可捕获的宝可梦`, shWhenBerry: (b) => `（需${b}）`,
      shOptWorth: (k) => `推荐 ${k}`, shOptAll: (k) => `全部 ${k}`, shOptNoWorth: (k) => `本场没有目标或推荐的宝可梦；「全部」中有 ${k} 种`,
      shOptRec: (k, to) => `攻略推荐第 ${k} 名${to ? `，进化为${to}` : ''}`,
      shOptRare: '稀有', shOptRareTip: (lack) => (lack ? '游戏里的「稀有」宝可梦，你还没有它的异色' : '游戏里的「稀有」宝可梦，你已有它的异色；异色各项能力值高 10%'),
      shOptShare: (p) => `出现 ${p}`, shOptShareTip: (n) => `这一场在这里遇到的是这条进化链，哪一阶段每次重开重新抽：以${n}出现的机会。捕获由场次固定，遇到就抓得住（有果子图标的要先吃捕获果子）`,
      shMissDraw: (n, names) => `${names.join('、')}：第 ${n} 场在其出没处都是别的宝可梦`, shMissRate: (n, names) => `${names.join('、')}：第 ${n} 场在其地区不是异色`,
      shMissRoam: (n, names) => `${names.join('、')}：所在章节有游荡宝可梦，无法安排`, shMissNone: (n, names) => `${names.join('、')}：当前没有道路能遇到`,
      shMissBall: (n, names) => `${names.join('、')}：第 ${n} 场投球无法捕获`, shMissLate: (n, names) => `${names.join('、')}：第 ${n} 场已来不及安排`,
      shMissLater: (n, names) => `${names.join('、')}：第 ${n} 场现在落不到，要等它那一行标的时段或天气`, shPickWait: '待条件', shClear: '无天气', shLaterFrom: (a) => `${a} 起`, shLaterSpan: (a, b) => `${a}–${b}`,
      shFresh: (a, b) => (a === b ? `重开后第 ${a} 场` : `重开后第 ${a}–${b} 场`), shFreshNow: '立即重开即可',
      shFar: (n, k, a, to) => `第 ${n} 场是异色，还要 ${k} 场；${to != null ? `剩 ${a} 场时去${to}守着` : `剩 ${a} 场以内才开始安排`}`, shFarBerry: (n, k, a, b, to) => `第 ${n} 场吃了${b}是异色，还要 ${k} 场；${to != null ? `剩 ${a} 场时去${to}守着` : `剩 ${a} 场以内才开始安排`}`,
      shChoose: '选定', shUnchoose: '取消', shChoiceOff: '开启「异色定位」后生效',
      shPicked: (n) => `已选定${n}`, shPickedAuto: (n) => `已自动选定${n}`,
      shPickDead: '失效', shPickDeadTip: '这一场先按异色目标安排；条件恢复后自动换回，也可以改选或取消',
      shThisRun: (s) => `本轮第 ${s} 步`, shMorePlaces: (k) => `另 ${k} 处`, shGotPick: (n) => `抓到了异色${n}！`,
      shStay: (n, s, who) => `第 ${n} 场在本轮第 ${s} 步：${who}`, shMove: (place, who) => `重开到${place}：${who}`,
      shGoWait: (place, who) => `去${place}守着这只异色：${who}`, shWait: (n, k, j, who) => `第 ${n} 场还要 ${k} 场，${j ? `到还差 ${j} 场时重开` : '到下一场就是它时重开'}：${who}`, shKeep: '这一轮的野生打完了，重开本章接着守',
      shReroll: (n, place) => `这只异色是${n}，不是目标；重开到${place}再遇一次`, shHere: (n) => `异色${n}出现了，交给游戏捕捉`,
      shNoWay: (n) => `第 ${n} 场在已解锁的地图里出不了抓得到的目标，照常进行`, shGaveUp: (n, k) => `第 ${n} 场已重开 ${k} 次仍没对上，这一只不再安排`,
      shGot: (n) => `抓到了异色${n}！已从异色目标里移除`, shCapOff: '游戏的自动捕捉没开，异色出现了也不会抓',
      shRecSrc: '「攻略推荐」的名次来自 PokeCatch Online 攻略站「异色推荐」的「全部终局」排名（作者 EEEEEEEEdison）',
      shinyWild: '野生', shinyEggs: '孵蛋',
      slWallet: (m, c) => `${m} ₽ · ${c} 币`, slCost: (c) => `每转 ${c} ₽`, slTabCost: (c) => `每转 ${c} ₽ × 倍率`, slSpins: () => '转', slSmall: '小奖', slAfford: (n) => `可转 ${n} 次`, slAffordH: '可转',
      csSlots: '老虎机', csPachi: '弹珠台',
      pcCounts: (s, b) => `已发射 ${s} · 进洞 ${b}`, pcTop: '后续好奖品', pcNext: (n) => `后续 ${n} 次进洞`,
      pcAt: (n) => `第 ${n} 次进洞`, pcNoTop: (n) => `后续 ${n} 次进洞内没有`, pcStone: '进化石',
      eggNoSave: '尚未读取存档',
      eggInc: '孵化器', eggIncEmpty: '孵化器为空', eggReady: '可孵化',
      eggNext: '下一颗', eggNoParent: '培育屋中没有可生蛋的宝可梦', eggFrom: (p) => `亲代 ${p}`, eggBerry: (n) => `靛莓果加成 ${n} 颗`,
      eggNextShiny: '下一只异色', eggAfterShiny: '再下一只异色', eggToGo: (n) => `还差 ${n} 颗`, eggNone: '暂无',
      eggUpcoming: (n) => `接下来 ${n} 颗`, eggShinyCount: (n) => `异色 ${n}`,
      eggShiny: '异色', eggMaybe: '可能异色', eggPending: '待定',
      eggHatched: (n) => `累计孵化 ${n}`,
      eggLinked: '已绑定账号：异色由服务器判定，此处仅为本地预测',
      eggPredOff: '服务器结果与本地算法不符，已关闭异色预测',
      eggLinkedTag: '本地预测', eggPredOffTag: '预测已关',
      ugLocked: (b) => `获得${b}后开放`, ugNoSave: '先在游戏里打开一次地下通道',
      ugToday: '今天', ugLeft: (n, of) => `还能派 ${n}/${of} 次`, ugNextNo: (n) => `下一次是 ${n} 号`,
      ugBay: (b) => `${b} 号栏位`, ugFree: '空闲', ugBack: '已回来，可领取', ugFloor: (f, of) => `第 ${f}/${of} 层`, ugIn: (d) => `${d}后回来`,
      ugThen: (x) => `之后：${x}`, ugUnknownTheme: '通道未定',
      ugPlan: '推荐队伍', ugCalc: '计算', ugRecalc: '重新计算', ugStop: '停止', ugCalcing: (a, b) => `计算中 ${a}/${b}`,
      ugTeamsNone: '为每条通道找出一队和二队。',
      ugTeamsStale: '之后派出过探险，或者已经过了一天；重新计算更准。', ugCandyRedo: (n) => `有 ${n} 只宝可梦在这之后进了糖果工厂，派不出去；重新计算。`, ugPlanFail: '计算失败，请重试。',
      ugNoneLeft: '今天的次数用完了。', ugNoTeam: '可派的宝可梦不足 3 只。',
      ugTeam: ['一队', '二队'], ugNoTeam2: '剩下的宝可梦不足 3 只',
      ugDeep: (f, exact) => (exact ? `${f} 层` : `约 ${f} 层`), ugDeepTip: (list) => `按接下来 ${list.length} 次的编号模拟：${list.map(([n, f]) => `${n} 号到第 ${f} 层`).join('，')}`,
      ugNextOf: (b) => `${b}的下一条`, ugSendTo: (b, n) => `${b}派 ${n} 号`, ugStart: (f) => `${f} 层出发`,
      ugKeepTo: (b, n) => `${b}留到 ${n} 号`, ugBackTo: (b, n) => `${b}回来后派 ${n} 号`, ugFor: (n) => `派 ${n} 号`,
      ugOrder: '派遣顺序', ugAny: '任选计划外的 3 只', ugWait: '等栏位回来',
      ugWaitFor: (b) => `等 ${b}回来`, ugOr: '或 ', ugTwinTip: (lv, sum) => `Lv.${lv} · 能力值总和 ${sum}`,
      ugRest: '剩下最强的三只', ugShiny: '(闪)', ugDrawnBay: (th) => `抽到${th}的栏位`, ugDrawnTo: (n) => `抽到它的栏位派 ${n} 号`,
      ugNowTag: '现在派', ugKeepTag: '先留着', rankTip: (r) => `等阶 ${r}`,
      ugApplyTip: '把这三只放进这个栏位的队伍，和在地下页选队一样，出发层也一起选好；不会派出。', ugApplyAway: '栏位回来后才能应用',
      ugFromPick: (n) => `出发层要在地下页选第 ${n} 层`, ugApplyStale: '这支队伍有宝可梦已经派出、进了糖果工厂或不在电脑里，请重新计算。',
      ugMore: (n) => `另有 ${n} 次，派完这些再排`,
      ugInParty: '队伍中', ugBuddy: '伙伴', ugInCandy: '糖果工厂',
      ugLog: '挖矿记录', ugLogNone: '还没有记录', ugRuns: (n) => `共 ${n} 次`,
      ugAhead: '奖励透视', ugFromH: '出发层', ugFloors: (fs) => `${fs}\u00a0层`, ugNoGeode: (n) => `${n} 层内没有晶洞`,
      ugAway: '探险中', ugStill: '还会拿到', ugGot: '带回',
      btLegends: '传说', btElite: '精英·传说', btLeague: '精英·联盟', btGyms: '道馆',
      btTabs: { raid: '团体战', zone: '传说', elite: '精英', league: '联盟', gym: '道馆' },
      btCalc: '计算', btRecalc: '重新计算', btStop: '停止', btApply: '应用', btNow: '当前', btBest: '最佳',
      btWorking: (n) => `模拟中，已打 ${n} 场`, btWon: (w, n) => `${n} 场赢 ${w} 场`,
      btSame: '已是最佳', btApplied: '已应用', btRate: (p) => `胜率 ${p}%`, btNoWin: '都打不过', btNoWinBest: '都打不过；最佳是离赢最近的队伍', btAll: '全部计算', btQueued: '排队中',
      btAwayIn: (s, d) => `${s} 在地下探险，${d}后回来，领取后才能应用`, btAwayBack: (s) => `${s} 已探险回来，领取后才能应用`, btAwayTag: '探险中',
      btNoMons: '没有能在这里出战的宝可梦', btFail: '计算失败，请重试。', btNone: '现在没有可以计算的对战。',
      btOpenNow: '开放中', btSealed: '封印未解', btTier: (r) => `精英 ${r}`, btLeagueName: (r) => `${r}联盟`,
      btHere: '本章', btFurthest: '最远章节', btFighting: '这场对战正在进行，打完再应用', btStale: '队伍里有宝可梦已不能上场，请重新计算。',
      btCutKind: '同种宝可梦只能带一只', btCutApart: (s) => `不能和${s}同队`, btCutLegend: '精英战只能带一只传说宝可梦', btCutHere: '不能在这里出战',
      btCutNote: (s, why) => `${s}不会出战：${why}`, btAtOpen: '区域现在关闭，按它开放时模拟。', btShut: '这个区域一个月内都不开放，算不出来。',
      btRaids: '团体战', btBloc: '宝可方块首领', btCandy: '糖果工厂', btPlayed: '今天已打过',
      btTastes: { atk: '辣', def: '酸', spa: '涩', spd: '苦', spe: '甜', all: '全部口味' },
      btCandySub: (type, best) => `今日属性：${type}${best ? ` · 记录第 ${best} 层` : ''}`,
      btNoDay: '游戏还没载入今天的数据，先在游戏里打开它一次。', btRunning: '糖果工厂正在进行，这一局结束后再计算和应用。',
      btStep: (lv, r) => (r ? `${r} 阶` : `Lv.${lv}`), btBar: (p) => `最后一条血打掉 ${p}%`,
      btFloor: (n) => `第 ${n} 层`, btFloors: (mean, top) => `平均到第 ${mean} 层，最远第 ${top} 层`,
      btTower: '对战塔', btTowerBest: (n) => `本周记录第 ${n} 层`, btTowerNone: '本周还没有记录', btTowerAt: (n) => `这一局在第 ${n} 层`,
      btTowerCont: '这一局', btTowerFresh: '重新开始', btTowerFrom: (floor, n) => `从第 ${floor} 层起，${n} 只能上场`,
      btTowerRuns: (n, mean, lo, hi) => `${n} 局：平均到第 ${mean} 层，最低第 ${lo} 层，最高第 ${hi} 层`, btTowerNo: '游戏现在不让开始对战塔。',
      btRaid: (r) => `${r}团体战`, btRaidTries: (n) => `今天挑战 ${n} 次`, btRaidPity: (n, max) => `大师球进度 ${n}/${max}`, btRaidPityReady: '大师球已就绪', btRaidDone: '今天已抓到',
      btRaidNoDay: '游戏还没载入今天的团体战：团体战要登录游戏账号，在游戏里打开一次团体战页面。', btRaidNoAllies: '游戏还没在你的存档里备好这场团体战的同伴，先在游戏里打开它一次。',
      btRaidFriend: (s) => `好友 ${s}`, btRaidWith: (s) => `同伴：${s}`, btRaidWon: (w, n, turns) => `${n} 场赢 ${w} 场，平均 ${turns} 回合打倒首领`, btRaidBusy: '正在打这场团体战，离开后再应用',
      btWbDay: (d, n) => `护盾第 ${d}/${n} 天`, btWbBoost: (x) => `×${x}`, btWbLeft: (n) => `今天剩 ${n} 次`, btWbCatch: '现在可以捕获，去游戏里挑战',
      btWbNoLeft: '今天的攻击已经用完，明天再来。', btWbDmg: (n) => `伤害 ${n}`, btWbTip: (lo, hi, s) => `实际在 ${lo} 到 ${hi} 之间（游戏随机 ±10%）；这支队伍撑 ${s} 秒`,
      btWbGame: '游戏自选', btWbNext: (k) => `第 ${k} 次`, btWbTotal: (k, total, game) => `今天 ${k} 次合计伤害 ${total}${game ? `（全按游戏自选是 ${game}）` : ''}`,
      help: {
        route: '每格一步：金色为目标，绿线为重玩点，星标为野生异色所在场，白框为当前步。点格子查看该步内容。',
        mons: '点击设为目标，再次点击取消；绿点表示未收录。自动模式选「目标」后，越过最后一个目标即重玩本章。',
        drops: '自开始本章（或清零）起，游戏自身计数的增量；道具含购买所得。',
        auto: '目标：越过本章最后一个目标后重玩。道具：取完本轮道具点后重玩。第 N 步：到达该步后重玩。队列：按追捕页的队列跨章节捕捉。重玩前追加的步数在右上角设置中调整。',
        queue: '自上而下捕捉，拖动左侧把手排序；只前往已解锁且当前可捕获的地点。自动模式选「队列」开始。',
        roam: '击败地区冠军后出现，定时移动；加入队列即可追捕。',
        dex: '仅缺失的种类可加入队列；可升级进化的改为捕捉低阶。赠送、化石、交换等途径仅列出。点击一行查看全部来源。',
        shNext: '野生战斗按顺序编号：编号决定是否异色、遇到哪只，以及投球能否捕获。战斗中途重开或换章，编号会退回。',
        shList: '亮星为异色；暗星需果子生效才是异色。右侧为该场选定的宝可梦。',
        shTargets: '异色临近时，排在前面的目标优先；下方还可为单场另选一只。',
        shOpts: '选定后，该场异色只为它安排，之后恢复目标顺序；选定的宝可梦因时段、天气、进度等变化这一场抓不到时标为「失效」并写明原因，期间按异色目标安排，能抓时自动换回。「推荐」含异色目标、攻略推荐（奖牌数字为攻略名次）和游戏「稀有」宝可梦（标「稀有」，还没有异色的排前面；异色各项能力值高 10%，已有异色的也列出；不会自动选定）。没标条件的现在就能落到；前面带时段、天气或潮汐图标和时间的，是未来 24 小时里换成这些条件时这一场才会是它（按游戏自己的时钟和天气预报，正在生效的果子只算到用完），要在那段时间打到这一场；选定它会标「待条件」，到时自动安排。名字后的「出现」是这一场异色以该形态出现的机会，形态每次重开重新抽；捕获由场次固定，列出的都抓得住。果子图标表示需要该果子，灰色表示届时不会自动使用：捕获果子让球抓得住；蕉香果、谜芝果改变这一场出现哪只（不改变是否异色），背包里有时也列出只有吃了才出现的，悬停可看何时使用，开着异色定位选定后会届时自动使用。正在生效的果子按最近的速度算到那一场前用完的，不再计入。',
        eggs: '根据存档推算孵化器、下一颗蛋与异色蛋。',
        slots: '绿色：余额足以转到该次；小奖后为该转所得代币。',
        pachi: '中间的洞有时会留住弹珠并给出道具；每次进洞的奖品是固定的。',
        ugToday: '次数每天巴黎午夜恢复；每只宝可梦每天只能去一次。栏位的下一条通道在上一趟出发时随机抽出，所以每个栏位只能提前知道一条。',
        ugPlan: '每条通道各找一队和二队，都从整个 PC 里挑，只为展示这条通道的极限层：不同通道会用到同一只，实际派哪几只以派遣顺序为准。挑法用游戏自己的模拟（在沙盒里，不存档）：先按「能力值总和 × 属性系数」选出在这条通道里最强的 12 只（属性系数按游戏的相克表：它的属性打通道的属性、通道的属性打它，各是几倍），各自单独打一遍；单独走得最深的 8 只再三只一组，按单独层数之和挑 20 组一起打。守卫前的胜负看每个编号的随机数，所以最深的 4 组再用后面两个编号各打一遍，三次平均最深的就是一队。二队从剩下的宝可梦里用同样的方法找。三只要符合游戏选队时的规则：同一种宝可梦一队只能带一只（异色和普通的分开算），莱希拉姆不能和酋雷姆、焰白酋雷姆同队，捷克罗姆不能和酋雷姆、暗黑酋雷姆同队。每队再试你已解锁的出发层，选拿到最多的：传说晶洞优先，再比晶洞，最后比层数。派遣顺序给这条通道排了编号时，层数和出发层就是那个编号上的；没排时是三次的平均（带「约」），悬停可看每次的结果。同一种宝可梦有好几只时，异色的那只名字后标 (闪)，悬停可看等级和能力值总和。头像角上的罗马数字是等阶（I 到 V），地下按等阶提高能力值。每个编号掉什么是定好的，下一趟总是用下一个编号，所以强队要留给只有它挖得到好东西的编号，前面的编号派弱一点的队。派遣顺序就是这样排的：下一条通道已知的栏位，各在今天接下来 6 个编号里选一个，配这条通道的一队或二队，出发层选在那个编号上拿到最多的（用游戏的模拟打那个编号，队伍不变的话真正派出会到同样的层数）。没排到的编号之后也会派，所以每支队伍在一个编号上只按它比这些队伍的中位数多拿的算；合计最多的排法胜出（一样多时选总共拿得多的），不重复用宝可梦，下一个编号必须由现在空着的栏位派，空着的栏位不闲置；每晚一个编号按少一个普通晶洞算，所以只有大多数队伍拿不到的传说晶洞，或多拿的晶洞比这个多，才值得让栏位等。栏位出发时会随机抽出它的下一条通道：不会是它这趟去的，也不会是别的栏位正在去或下一趟要去的。所以三个栏位、六条通道时，三个栏位都派出一次后，它们的下一条通道一定是这一轮没去的三条（哪个栏位抽到哪条随机）；派遣顺序也会排这三条通道：某条通道的队伍在后面某个编号能比大多数队伍多拿传说晶洞时，就把这队留给它，等抽到这条通道的栏位回来再派。排好后，每个编号再用同样的方法，从其他编号的队伍剩下的宝可梦里找在它那条通道走得最深的三只，在这个编号上拿得更多就换成这三只（一队被别的编号用了时，常常比二队强）。没排到栏位的编号等它之前派出的栏位回来再派（留给后面编号的栏位不动）。每派出一趟就重新计算一次，后面的安排可能会变。现在要派的编号标着「现在派」；空着、但要留给后面编号的栏位标着「先留着」，先别用。每个编号那一行的「应用」把这三只放进那个栏位的队伍，和在地下页选队一样（它们在别的栏位的队伍里时会被拿掉）；这次载入游戏后打开过地下页的话，出发层也一起选好。不会派出。出发层没选上时，那一行会写要在地下页选第几层，打开地下页后再按一次「应用」也行。栏位出去了要等它回来才能应用；队伍里有宝可梦已经派出、进了糖果工厂或不在电脑里时不会应用，要重新计算。',
        ugAhead: '探险按派出顺序编号，从开始玩累计，不按天重置。每一层掉什么由编号和层数定好，与队伍无关；队伍只决定走多深。这里列出接下来每个编号 400 层内各种晶洞在第几层。',
        battle: '「计算」用游戏自己的战斗引擎，在存档副本上把这场对战打很多遍：不写存档，不联网。先算当前队伍的胜率，再从 PC 里找胜率最高的队伍，最多约 20 秒。队伍遵守游戏的组队规则：同一只宝可梦只能上一只（精英和联盟按种类算），莱希拉姆、捷克罗姆都不能和酋雷姆同队，精英最多一只传说或幻之宝可梦，跨连接地区不能上场的也不会选。「应用」把队伍写进这场对战并存档，和在游戏里选队一样；道馆写入主队伍。传说区域连同路上 4 场野生对战一起算；道馆从道馆训练家打起，开场满血。「胜率」是另外 60 场模拟里赢下的比例，50% 附近最多可能差约 13 个百分点；新队伍要在这 60 场里赢得更多才会给出；当前队伍不满时（比如只上了 5 只），先用最强的补满再比，给出的总是满队；哪支队伍都赢不了时胜率是 0%，标「都打不过」，PC 里离赢最近的队伍（比如补满 6 只）仍会给出。「全部计算」把当前标签里的对战（传说和精英按地区）依次算完，「停止」会停下剩下的。「团体战」标签和游戏的团体战页面一样，放阿尔宙斯、今日团体战、糖果工厂、宝可方块首领和对战塔。今日团体战：你的 2 只加 2 位同伴（每位带 2 只）。同伴就是游戏给出的那些：游戏已经载入的好友排在前面，然后是游戏的训练家。在存档副本上用游戏的战斗引擎打首领，从 PC 和这些同伴里找胜率最高的组合；胜率一样时选打倒首领回合更少的（每轮投一次球，越快投得越多），再选好友多的。模拟里首领的捕获率设为 0，不会抓到、记录或分享任何东西。「应用」写入你的 2 只和同伴的选择并存档。团体战要登录游戏账号；游戏还没载入今天的团体战，或还没在存档里备好同伴时，先在游戏里打开一次。阿尔宙斯：一次攻击的伤害由游戏只按队伍的攻击力算定（队伍越强撑得越久，但有上限），这里直接用游戏的算法，取随机 ±10% 的中间值。今天剩下的攻击一起安排，每只一天只能攻击一次：先按游戏自己的选法（攻击力最高、每种一只），再在几次攻击之间交换宝可梦，让当天的总伤害更高。「当前」是游戏会派出的队伍，今天还没选过时就是游戏自选；「应用」写入下一次攻击的队伍并记为今天已选，打开游戏的世界首领页面时不会被换掉。宝可方块首领：游戏按日期和队伍（连同出场顺序）算定这次进攻，这里直接用游戏自己的算法算出结果，不用多次模拟：同一天、同样的队伍和顺序，实际进攻就是这个结果。最佳队伍连顺序一起找，「应用」按这个顺序写入。糖果工厂：每局从第 1 层打到全队倒下，在存档副本上用游戏的战斗引擎模拟，按平均到达的层数比较队伍；有一局正在进行时不能计算。两者都要先在游戏里打开一次，让游戏载入今天的首领、口味或属性。对战塔：队伍由游戏自己安排（每种宝可梦取能力值总和最高的一只，派还能上场的前 6 只；倒下的这一局不再上场，等级比本层低 10 级以上的也不能上场），所以不找队伍，只算能爬到第几层：从第 1 层重新开始，以及有进行中的一局时，带着剩下的宝可梦从它的层数接着打，各模拟最多 30 局；模拟不刷新记录、不进排行榜、不发动态。悬停在结果上可以看到细节（赢了几场、团体战平均几回合打倒首领、阿尔宙斯的伤害范围、首领掉落、最远层数、对战塔最低和最高的一局）；探险中的宝可梦图标变淡，悬停「应用」可以看到何时回来。',
      },
    },
    en: {
      title: 'PokeCatch Tools', tabChapter: 'Chapter', tabHunt: 'Hunt', tabDex: 'Dex', tabShiny: 'Shiny', tabSlots: 'Casino', tabMine: 'Mining', tabBattle: 'Battles',
      indoor: 'Indoors', other: 'Needs another time or weather', uncaught: 'Not caught', unknown: 'Unavailable',
      last: (s, n) => `Last target at step ${s}, ${n} to go`, lastHere: 'This is the last target step',
      noneAhead: 'No targets ahead', noneChapter: 'No targets here at this time and weather', noPicks: 'Click a Pokémon to target it',
      autoLabel: 'Auto', modes: { off: 'Off', chapter: 'Targets', items: 'Items', queue: 'Queue' }, modeSteps: (n) => `Step ${n}`, modeShiny: 'Shiny',
      modeTips: { off: 'No automatic moves', chapter: 'Replay the chapter after its last target', items: 'Replay the chapter after this run’s item steps', steps: (n) => `Replay the chapter after step ${n}`, queue: 'Hunt the Hunt tab’s queue across chapters' },
      stepAutoA: 'Replay after step', stepAutoB: '', setTitle: 'Settings', setLang: 'Language', extra: 'Extra steps before a replay', extraUnit: '',
      setUpd: 'Auto update check', setVer: 'Version', updOn: 'On', updOff: 'Off', updLatest: 'Up to date', updNotes: "What's new", updNow: 'Check now', updAsking: 'Checking…',
      updChip: (v) => `Update ${v}`, updGo: 'Update', updTip: (v, cur) => `Version ${v} is out (you have ${cur}): click to open the install link, where your userscript manager offers the update`,
      updToast: (v) => `PokeCatch Tools ${v} is out: open the panel and click "Update ${v}" at the top to update`, updUpToDate: (v) => `Up to date: ${v}`, updFail: 'Could not check for updates; try again later',
      willReplay: (s) => `This run replays after step ${s}`, restarted: (n) => `${n} automatic moves`,
      special: 'Not tracked in events, leagues, the tower or legend zones',
      loading: 'Waiting for the game…', noHook: 'Could not attach to the game. Reload the page.', paused: 'Several runs in a row had no targets, so auto replay is paused',
      gamePaused: 'Game paused; automatic moves wait until it resumes',
      backTo: (place) => `Going back to ${place}, where you were`,
      caught: 'Caught', target: 'Target', replayAt: 'Replay point',
      got: (n) => `Caught ${n}! Auto replay is off, the run carries on`,
      gotPick: (n) => `Caught ${n}!`,
      itemLast: (s, n) => `Last item step at step ${s}, ${n} to go`, itemHere: 'This is the last item step',
      itemNone: 'No item step on this run', itemDone: 'This run’s item steps are done', itemNoRoute: 'No route here has item steps, so it does not replay',
      itemPaused: (n) => `${n} runs in a row had no item step, so auto replay is paused`,
      types: { wild: 'Wild', static: 'Static', trainer: 'Trainer', item: 'Item', heal: 'Heal', gym: 'Gym', berry: 'Berry tree', gift: 'Gift', riddle: 'Inscription' },
      qSearch: 'Search a Pokémon to queue', secQueue: 'Queue', qEmpty: 'The queue is empty', qCaught: 'All caught', qToDex: 'Add from the Pokédex',
      qNow: (c) => `Catchable now · ${c}`, qActive: (c) => `Hunting · ${c}`,
      qNeed: (w, c) => `Needs ${w} · ${c}`, qNeedAt: (w, c, at) => `Needs ${w} · ${c} · from about ${at}`, qNotSoon: 'Not within the next 24 hours',
      qNowhere: 'Not in any unlocked chapter', qRegionLocked: (r) => `${r} is not open yet; hunted once you get there`, tomorrow: 'tomorrow',
      qRate: (n, b) => `about once every ${n} battles${b ? ', berries included' : ''}`,
      qHunting: (n, c) => `Hunting ${n} · ${c}`, qWaitFront: (n) => `Finishing this run first, then ${n}`,
      qIdle: 'Nothing in the queue is catchable now, pushing the newest chapter', qIdleNext: (n, at) => `Nothing in the queue is catchable now, pushing the newest chapter; ${n} from about ${at}`, qAllDone: 'Queue done, pushing the newest chapter',
      qCaptureOff: "The game's auto capture is off, so nothing gets caught", qGot: (n, k) => `Caught ${n}! ${k} left in the queue`,
      qGotAll: (n) => `Caught ${n}! Queue done, heading back to the newest chapter`,
      dexAdd: 'Queue', dexAddBase: 'Queue base', dexIn: 'Queued', cardAdd: 'Add to queue', cardIn: 'In queue',
      dexScope: 'Pokédex scope', dexNational: 'National', dexCurrent: 'Current region', dexOpen: 'Opened regions', dexLocked: 'not open', dexFilter: 'Status',
      dexAll: 'All statuses', dexMissing: 'Missing', dexHeld: 'Owned', dexLost: 'No longer owned', dexNever: 'Never registered', dexApart: 'In your other PC',
      dexType: 'Type', dexAllTypes: 'All types', dexForms: 'Forms', dexFormsTip: 'List other forms too', dexSearch: 'Search a name or number',
      dexOwned: 'Owned', dexListed: (n) => `${n} listed`,
      dexVia: (n, how, own) => `Evolves from ${n} (${how})${own ? ` · own ${own}` : ''}`,
      dexNone: 'Nothing in this scope matches', dexNoRoute: 'No regular source in opened chapters; check the game Pokédex for special methods',
      dexEvolve: (n) => `Evolves from ${n} (by hand)`,
      dexRoamDone: 'Roamer already caught; cannot hunt it again', dexWait: 'Waiting for conditions',
      dexPrev: 'Previous', dexNext: 'Next', dexPage: (n, k) => `Page ${n}/${k}`, dexCard: 'Open the game’s Pokédex card',
      typeNames: { normal: 'Normal', fire: 'Fire', water: 'Water', grass: 'Grass', electric: 'Electric', ice: 'Ice', fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug', rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy' },
      phenom: 'Phenomenon', rare: 'Rare', phKinds: { grass: 'Rustling grass', dust: 'Dust cloud', shadow: 'Passing shadow', ripple: 'Rippling water' },
      noPhenom: 'No wild phenomenon in this run can give a target', qPhenom: (k, c) => `Phenomenon · ${k} · ${c}`,
      secRoam: 'Roaming legendaries', roamNone: 'They appear after a region’s Champion', roamAllCaught: 'All caught',
      roamAt: (c, m) => `${c} · moves in about ${m} min`, roamMoving: 'Moving…', roamHere: 'Roaming',
      qRoamMoving: (n) => `${n} is moving; waiting for it to land`,
      noTargets: 'No targets yet', qNoneHere: 'Nothing in the queue is catchable in this chapter now',
      roamAway: (n, c) => `${n} is in ${c} now`, roamNotRun: (n) => `${n} is not on this run`,
      atName: (n, s, k) => `${n} at step ${s}, ${k} to go`, hereName: (n) => `${n} is at this step`, replayAfter: (s) => `replays after step ${s}`,
      secMons: 'Pokémon here', nTargets: (n) => `${n} targeted`,
      drops: 'Drops', dropsReset: 'Reset', dropsNone: 'None yet',
      dropsTime: 'Time', dropsBattles: 'Battles', dropsCaught: 'Caught', dropsHatched: 'Hatched', dropsXp: 'EXP', dropsMoney: 'Money', dropsItems: 'Items',
      dropsRate: (n) => `${n}/h`, dropsShiny: (n) => `${n} shiny`,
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
      shNextLabel: 'Next wild shiny', shToGo: (k) => `${k} to go`, shOn: (n) => `Battle ${n}, a shiny, is on now`, shNone: (k) => `No shiny in the next ${k} wild battles`,
      shEta: (s) => `Due in about ${s}`, shPace: (n) => `${n} battles an hour`,
      shHM: (h, m) => (h ? `${h} h ${m} min` : `${m} min`),
      shBerryOn: (b, m) => `${b} active, ${m} min left`,
      shBerryNow: 'eating one now covers it', shBerryAt: (n) => `eat one after battle ${n}`, shBerryLasts: 'the active one lasts',
      shOnlyBerry: (b) => `shiny only while a ${b} is active`, shBerryHave: (b, n) => `${b} ×${n}`,
      shOnlyIn: (regs) => `shiny only in ${regs.join(', ')}`, shOnlyRun: (n, regs) => `Battle ${n} is shiny only in ${regs.join(', ')}`, shWhenAway: (regs) => ` (shiny only in ${regs.join(', ')})`,
      shAwayFirst: (n, k, regs) => `Battle ${n} comes first, shiny only in ${regs.join(', ')}; ${k} to go`,
      shEat: (b) => `Eat a ${b} when it's time`, shEatTip: (b, k) => `For a battle only the ${b} makes shiny, taps the ${b} in the game's Consumables box at the time shown above; before your pace is known, within ${k} battles of it. Not while the active one lasts`,
      shEatAt: (b, n) => `eats a ${b} after battle ${n}`, shEatLasts: (b, n) => `the active ${b} lasts until battle ${n}`, shEatSoon: (b, n) => `eating a ${b} for battle ${n}`,
      shEatNone: (b) => `no ${b} left`, shEatNoBag: () => 'eats on the Adventure screen', shEatFailed: (b, n) => `eating a ${b} for battle ${n} did not work; not trying again for it`,
      shAhead: (n) => `wild battles to go · shiny battle ${n}`, shNextUp: (n) => `The next wild battle is shiny · battle ${n}`,
      shAheadBerry: (n, b) => `wild battles to go · shiny battle ${n} while a ${b} is active`, shNextUpBerry: (n, b) => `The next wild battle is shiny while a ${b} is active · battle ${n}`, shPlainNext: (n, k, b) => `Without a ${b}: battle ${n}, ${k} to go`,
      shSeqLabel: 'Wild shinies ahead', shGap: (k) => `${k} ordinary`, shAbout: (s) => `in about ${s}`,
      shCatchBerry: (b) => `needs a ${b} first`, shCatchEat: (b) => `eats a ${b} in time`, shDrawEat: (b) => `eats a ${b} in time once picked`,
      shStepHere: (n, s, k) => (k > 0 ? `Shiny battle ${n} at step ${s}, ${k} to go` : `Shiny battle ${n} is at this step`), shNotRun: (n) => `Shiny battle ${n} is not on this run`, shShiny: 'Shiny',
      shTargets: 'Shiny targets', shSearch: 'Search a Pokémon to target its shiny', shOwned: 'shiny owned', shAdd: 'Add',
      shAuto: 'Steer to shinies', shAutoTip: (a, b) => `Within ${a} wild battles of the next shiny, moves to the chapter where it can land on a target and waits there, then restarts at the right moment, earlier targets first; when the one ball needs a ${b}, taps the ${b} in the game's Consumables box in time, and likewise the Nanab or Enigma Berry a pick needs to appear; the game's auto capture catches it`,
      shAutoPick: 'Pick for me', shAutoPickTip: (a) => `Pick for me: when the next shiny is within ${a} wild battles, has no pick and lands on no target, picks the best-ranked guide pick in Worth it whose one ball holds and that needs no Nanab or Enigma Berry. Change it, or cancel it and that shiny gets no automatic pick`,
      shCanBe: (n) => `What battle ${n} can catch`, shCanBeNone: (n) => `Battle ${n} catches nothing anywhere still in reach`, shWhenBerry: (b) => ` (with a ${b})`,
      shOptWorth: (k) => `Worth it ${k}`, shOptAll: (k) => `All ${k}`, shOptNoWorth: (k) => `No target or guide pick at this battle; All has ${k}`,
      shOptRec: (k, to) => `Guide rank ${k}${to ? `, evolves into ${to}` : ''}`,
      shOptRare: 'Rare', shOptRareTip: (lack) => (lack ? 'A Pokémon the game ranks Rare, whose shiny you do not have yet' : 'A Pokémon the game ranks Rare, whose shiny you have; a shiny has 10% higher stats'),
      shOptShare: (p) => `${p} chance`, shOptShareTip: (n) => `This battle here meets this evolution line, its stage drawn anew on each restart: the chance it shows as ${n}. The capture is fixed by the battle: met is caught (with a berry icon, after a capture berry)`,
      shMissDraw: (n, names) => `${names.join(', ')}: battle ${n} is another Pokémon wherever it appears`, shMissRate: (n, names) => `${names.join(', ')}: battle ${n} is no shiny in its region`,
      shMissRoam: (n, names) => `${names.join(', ')}: a roamer holds its chapters, so it cannot be steered there`, shMissNone: (n, names) => `${names.join(', ')}: no route gives it now`,
      shMissBall: (n, names) => `${names.join(', ')}: the one ball does not hold at battle ${n}`, shMissLate: (n, names) => `${names.join(', ')}: battle ${n} is too close to steer`,
      shMissLater: (n, names) => `${names.join(', ')}: battle ${n} cannot be it now, only at the time of day or weather its row shows`, shPickWait: 'waits for its time', shClear: 'No weather', shLaterFrom: (a) => `from ${a}`, shLaterSpan: (a, b) => `${a}–${b}`,
      shFresh: (a, b) => (a === b ? `battle ${a} after a restart` : `battles ${a}–${b} after a restart`), shFreshNow: 'restart now',
      shFar: (n, k, a, to) => `Battle ${n} is shiny, ${k} to go; ${to != null ? `moving to ${to} within ${a}` : `steering starts within ${a}`}`, shFarBerry: (n, k, a, b, to) => `Battle ${n} is shiny with a ${b}, ${k} to go; ${to != null ? `moving to ${to} within ${a}` : `steering starts within ${a}`}`,
      shChoose: 'Pick', shUnchoose: 'Cancel', shChoiceOff: 'Takes effect with Steer to shinies on',
      shPicked: (n) => `Picked: ${n}`, shPickedAuto: (n) => `Picked for you: ${n}`,
      shPickDead: 'not catchable now', shPickDeadTip: 'Meanwhile steering goes for your targets; the pick takes over again once conditions allow, or pick another, or cancel',
      shThisRun: (s) => `step ${s} of this run`, shMorePlaces: (k) => `+${k} more`, shGotPick: (n) => `Caught a shiny ${n}!`,
      shStay: (n, s, who) => `Battle ${n} lands on step ${s} of this run: ${who}`, shMove: (place, who) => `Restarting at ${place}: ${who}`,
      shGoWait: (place, who) => `Moving to ${place} to wait for the shiny: ${who}`, shWait: (n, k, j, who) => `Battle ${n} in ${k}; ${j ? `restarting when ${j} remain` : 'restarting right before it'}: ${who}`, shKeep: "This run's wild battles are done; restarting the chapter to keep waiting",
      shReroll: (n, place) => `This shiny is ${n}, not a target; restarting at ${place} to meet it again`, shHere: (n) => `A shiny ${n} is here; the game's capture takes over`,
      shNoWay: (n) => `Battle ${n} gives no catchable target in any unlocked chapter; the run carries on`, shGaveUp: (n, k) => `Battle ${n} still missed after ${k} restarts; leaving this one`,
      shGot: (n) => `Caught a shiny ${n}! Removed from the shiny targets`, shCapOff: "The game's auto capture is off, so a shiny would not be caught",
      shRecSrc: "Guide ranks come from the All Endgame ranking of the PokeCatch Online guide's shiny priority page (by EEEEEEEEdison)",
      shinyWild: 'Wild', shinyEggs: 'Eggs',
      slWallet: (m, c) => `${m} ₽ · ${c} coins`, slCost: (c) => `${c} ₽/spin`, slTabCost: (c) => `${c} ₽ × bet per spin`, slSpins: (n) => (n === 1 ? 'spin' : 'spins'), slSmall: 'Small', slAfford: (n) => `can afford ${n}`, slAffordH: 'Afford',
      csSlots: 'Slots', csPachi: 'Pachinko',
      pcCounts: (s, b) => `${s} shots · ${b} kept`, pcTop: 'Good items from the middle hole', pcNext: (n) => `The hole's next ${n} items`,
      pcAt: (n) => `${ordinal(n)} ball it keeps`, pcNoTop: (n) => `none in the next ${n} balls it keeps`, pcStone: 'Evolution stone',
      eggNoSave: 'No save yet',
      eggInc: 'Incubator', eggIncEmpty: 'Incubator is empty', eggReady: 'Ready',
      eggNext: 'Next egg', eggNoParent: 'Nothing here can breed', eggFrom: (p) => `from ${p}`, eggBerry: (n) => `Belue ×2: ${n} left`,
      eggNextShiny: 'Next shiny', eggAfterShiny: 'Shiny after that', eggToGo: (n) => `${n} to go`, eggNone: 'None soon',
      eggUpcoming: (n) => `Next ${n}`, eggShinyCount: (n) => `${n} shiny`,
      eggShiny: 'Shiny', eggMaybe: 'Shiny?', eggPending: 'Pending',
      eggHatched: (n) => `${n} hatched`,
      eggLinked: 'Linked account: the server decides shiny; marks here are local guesses',
      eggPredOff: "Server results don't match the formula; shiny guesses are off",
      eggLinkedTag: 'Local guess', eggPredOffTag: 'Guesses off',
      ugLocked: (b) => `Opens after the ${b}`, ugNoSave: 'Open the Underground once in the game first',
      ugToday: 'Today', ugLeft: (n, of) => `${n} of ${of} left`, ugNextNo: (n) => `next #${n}`,
      ugBay: (b) => `Bay ${b}`, ugFree: 'Free', ugBack: 'Back, ready to collect', ugFloor: (f, of) => `floor ${f}/${of}`, ugIn: (d) => `back in ${d}`,
      ugThen: (x) => `then ${x}`, ugUnknownTheme: 'tunnel not drawn yet',
      ugPlan: 'Teams', ugCalc: 'Work it out', ugRecalc: 'Again', ugStop: 'Stop', ugCalcing: (a, b) => `Working it out ${a}/${b}`,
      ugTeamsNone: 'Finds each tunnel a first and a second team.',
      ugTeamsStale: 'Expeditions have left or a new day began since; work it out again for a closer fit.', ugCandyRedo: (n) => `${n} of these went on a Candy Factory run since and cannot go; work it out again.`, ugPlanFail: 'Could not work it out; try again.',
      ugNoneLeft: 'No expeditions left today.', ugNoTeam: 'Fewer than 3 Pokémon can go.',
      ugTeam: ['Team 1', 'Team 2'], ugNoTeam2: 'Fewer than 3 others can go',
      ugDeep: (f, exact) => (exact ? `floor ${f}` : `~floor ${f}`), ugDeepTip: (list) => `Played on the next ${list.length} numbers: ${list.map(([n, f]) => `#${n} to floor ${f}`).join(', ')}`,
      ugNextOf: (b) => `${b} next`, ugSendTo: (b, n) => `${b}: #${n} now`, ugStart: (f) => `from floor ${f}`,
      ugKeepTo: (b, n) => `${b}: keep for #${n}`, ugBackTo: (b, n) => `${b}: #${n} once back`, ugFor: (n) => `for #${n}`,
      ugOrder: 'Order', ugAny: 'any three the order leaves', ugWait: 'Once a bay is back',
      ugWaitFor: (b) => `Once ${b} is back`, ugOr: ' or ', ugTwinTip: (lv, sum) => `Lv.${lv} · stat total ${sum}`,
      ugRest: 'best three left', ugShiny: ' (shiny)', ugDrawnBay: (th) => `the bay drawing ${th}`, ugDrawnTo: (n) => `the bay drawing it: #${n}`,
      ugNowTag: 'Now', ugKeepTag: 'Keep', rankTip: (r) => `Rank ${r}`,
      ugApplyTip: "Puts these three in the bay's team, as picking them on the Underground screen does, with the start floor; it does not send them.", ugApplyAway: 'Once the bay is back',
      ugFromPick: (n) => `Pick start floor ${n} on the Underground screen`, ugApplyStale: 'One of this team has gone, is on a Candy Factory run or left the PC: work it out again.',
      ugMore: (n) => `${n} more once these have gone`,
      ugInParty: 'In party', ugBuddy: 'Buddy', ugInCandy: 'Candy run',
      ugLog: 'Mining record', ugLogNone: 'No record yet', ugRuns: (n) => `${n} runs`,
      ugAhead: 'Rewards ahead', ugFromH: 'Start floor', ugFloors: (fs, n) => `${n > 1 ? 'floors' : 'floor'} ${fs}`, ugNoGeode: (n) => `No geodes within ${n} floors`,
      ugAway: 'Out now', ugStill: 'Still to come', ugGot: 'Bringing back',
      btLegends: 'Legends', btElite: 'Elite legends', btLeague: 'Elite leagues', btGyms: 'Gyms',
      btTabs: { raid: 'Raids', zone: 'Legends', elite: 'Elite', league: 'Leagues', gym: 'Gyms' },
      btCalc: 'Work it out', btRecalc: 'Again', btStop: 'Stop', btApply: 'Apply', btNow: 'Current', btBest: 'Best',
      btWorking: (n) => `Playing it out: ${n} fights`, btWon: (w, n) => `Won ${w} of ${n}`,
      btSame: 'Already best', btApplied: 'Applied', btRate: (p) => `Wins ${p}%`, btNoWin: 'No team wins', btNoWinBest: 'No team wins; the best comes closest', btAll: 'Work out all', btQueued: 'Queued',
      btAwayIn: (s, d) => `${s} out on an expedition, back in ${d}; Apply once collected`, btAwayBack: (s) => `${s} back from the expedition; Apply once collected`, btAwayTag: 'On an expedition',
      btNoMons: 'No Pokémon can fight here', btFail: 'Could not work it out; try again.', btNone: 'No fight to work out right now.',
      btOpenNow: 'Open now', btSealed: 'Still sealed', btTier: (r) => `Elite ${r}`, btLeagueName: (r) => `${r} League`,
      btHere: 'This chapter', btFurthest: 'Furthest chapter', btFighting: 'This fight is under way; apply once it is over', btStale: 'A Pokémon of this team can no longer fight here; work it out again.',
      btCutKind: 'one of each kind', btCutApart: (s) => `not with ${s}`, btCutLegend: 'Elite takes one legendary', btCutHere: 'cannot fight here',
      btCutNote: (s, why) => `${s} will not fight: ${why}`, btAtOpen: 'The zone is shut now; played as when it opens.', btShut: 'This zone does not open within a month, so it cannot be worked out.',
      btRaids: 'Raids', btBloc: 'Pokéblock boss', btCandy: 'Candy Factory', btPlayed: 'Done today',
      btTastes: { atk: 'Spicy', def: 'Sour', spa: 'Dry', spd: 'Bitter', spe: 'Sweet', all: 'All flavors' },
      btCandySub: (type, best) => `Type of the day: ${type}${best ? ` · record: floor ${best}` : ''}`,
      btNoDay: 'The game has not loaded today’s yet: open it in the game once.', btRunning: 'A Candy Factory run is under way; work it out and apply once it ends.',
      btStep: (lv, r) => (r ? `Rank ${r}` : `Lv.${lv}`), btBar: (p) => `${p}% of its last bar`,
      btFloor: (n) => `Floor ${n}`, btFloors: (mean, top) => `floor ${mean} on average, ${top} at best`,
      btTower: 'Battle Tower', btTowerBest: (n) => `week's record: floor ${n}`, btTowerNone: 'No record this week', btTowerAt: (n) => `this run on floor ${n}`,
      btTowerCont: 'This run', btTowerFresh: 'Start over', btTowerFrom: (floor, n) => `from floor ${floor}, ${n} Pokémon able to fight`,
      btTowerRuns: (n, mean, lo, hi) => `${n} runs: floor ${mean} on average, ${lo} at worst, ${hi} at best`, btTowerNo: 'The game will not start the Battle Tower now.',
      btRaid: (r) => `${r} raid`, btRaidTries: (n) => `${n} ${n === 1 ? 'try' : 'tries'} today`, btRaidPity: (n, max) => `Master Ball gauge ${n}/${max}`, btRaidPityReady: 'Master Ball ready', btRaidDone: 'Caught today',
      btRaidNoDay: 'The game has not loaded today’s raids: they need you signed in to the game; open its Raids page once.', btRaidNoAllies: 'The game has not drawn this raid’s trainers in your save yet: open it in the game once.',
      btRaidFriend: (s) => `friend ${s}`, btRaidWith: (s) => `Allies: ${s}`, btRaidWon: (w, n, turns) => `Won ${w} of ${n}, the boss down in ${turns} turns on average`, btRaidBusy: 'This raid is under way; apply once you leave it',
      btWbDay: (d, n) => `shield day ${d}/${n}`, btWbBoost: (x) => `×${x}`, btWbLeft: (n) => `${n} left today`, btWbCatch: 'catchable now: take it on in the game',
      btWbNoLeft: 'No attack left today; come back tomorrow.', btWbDmg: (n) => `${n} damage`, btWbTip: (lo, hi, s) => `${lo} to ${hi} as the game rolls it (±10%); this team holds ${s} s`,
      btWbGame: 'Game’s pick', btWbNext: (k) => `Attack ${k}`, btWbTotal: (k, total, game) => `Today’s ${k} attacks: ${total} damage${game ? ` (the game’s own picks: ${game})` : ''}`,
      help: {
        route: 'One cell a step: gold holds a target, the green line is the replay point, the star is the wild shiny battle, the white frame is the step you are on. Tap a cell for what it holds.',
        mons: 'Click a Pokémon to target it, again to drop it; a green dot means not caught yet. With Auto on Targets, the chapter replays after the last one.',
        drops: "What the game's own counters gained since this chapter started here (or a reset); items include bought ones.",
        auto: 'Targets: replay the chapter after its last target. Items: after this run’s item steps. Step N: after that step. Queue: hunt the Hunt tab’s queue across chapters. Extra steps before a replay are under Settings, top right.',
        queue: 'Hunted top down; drag a row by its handle to reorder. Only unlocked places where it can be caught now. Set Auto to Queue to start.',
        roam: 'They appear after a region’s Champion and move from time to time; queue one to chase it.',
        dex: 'Only missing species can be queued; level-up evolutions hunt the lower form. Gifts, fossils and trades are listed only. Click a row for every source.',
        shNext: 'Wild battles are numbered in order: the number fixes shiny or not, the species and whether the one ball lands. Leaving mid-battle hands the number back.',
        shList: 'A bright star is a shiny; a dim one is shiny only while a berry is active. On the right, the Pokémon picked for that battle.',
        shTargets: 'When a shiny is near, earlier targets go first; below you can also pick one for a single battle.',
        shOpts: 'Pick one: that shiny is steered for it alone, then your targets take over. A pick this battle can no longer catch (time of day, weather, progress…) is marked not catchable now, with why; meanwhile steering goes for your targets, and the pick takes over again once it can be caught. Worth it lists shiny targets, guide picks (the medal number is the guide rank) and Pokémon the game ranks Rare, marked Rare, those whose shiny you do not have first (a shiny has 10% higher stats, so those you have are listed too; never picked for you). A row with no conditions can be landed now; one led by time of day, weather or tide icons and a time is what this battle gives only once those hold, in the next 24 hours by the game\'s own clock and weather forecast (a berry working now counts until it runs out), so the battle has to come then; picked, it waits for its time and is steered for then. The chance after the name is how often the shiny shows as that form, drawn anew on each restart; the capture is fixed by the battle, so each one listed is caught. A berry icon means it needs that berry; greyed, it will not be eaten for you. A capture berry gets the ball to hold; a Nanab or Enigma Berry changes which Pokémon this battle is (not whether it is shiny): with one in your bag, what only it gives is listed too, its tooltip says when to eat it, and once picked with steering on it is eaten in time. A berry working now that runs out before the battle at your recent pace no longer counts.',
        eggs: 'The incubator, the next egg and the next shiny egg, worked out from your save.',
        slots: 'Green: your money lasts until that spin. Small: the coins that spin pays.',
        pachi: 'The middle hole sometimes keeps a ball and gives an item; which item each kept ball gives is fixed in advance.',
        ugToday: 'Expeditions refill at midnight in Paris, and each Pokémon goes once a day. A bay’s next tunnel is drawn when its expedition leaves, so one tunnel per bay is known ahead.',
        ugPlan: "Each tunnel gets a first and a second team, both from your whole PC, only to show how deep it can go there: tunnels share Pokémon, so send what the order says. They are picked with the game's own simulation (in its sandbox, nothing saved). The 12 Pokémon strongest there by the sum of their stats times a type factor (how their types hit the tunnel's and how the tunnel's hit them, by the game's type chart) each go alone; the 8 going deepest alone then go in threes, the 20 threes deepest alone together first. A number's dice decide close fights at a guard, so the 4 deepest threes go again on the next two numbers, and the deepest on average is the first team. The second team is found the same way among the Pokémon left. A three keeps to the rules of the game's team picker: one of each Pokémon (a shiny one and a plain one of a kind count apart), Reshiram never with Kyurem or White Kyurem, Zekrom never with Kyurem or Black Kyurem. Each team then starts from the floor you have opened that brings the most: legendary geodes, then geodes, then floors. Once the order gives a tunnel a number, its rows show the floor and start floor on that number; otherwise the floor is the average of the three (marked ~), hover for each. When several of one species show, the shiny one is marked (shiny); hover for level and stat total. The Roman numeral on a sprite's corner is its rank (I to V), which raises its stats underground. What each number brings is fixed and the next expedition always takes the next number, so a strong team should wait for a number whose finds only it reaches while weaker teams take the numbers before. The order does that: each bay whose next tunnel is known takes one of today's next 6 numbers with that tunnel's first or second team, from the start floor bringing the most on that number (the game's simulation plays that very number; as long as the team does not change, the expedition gets just as deep). A number left out still goes later today, so on a number a team counts only for what it brings beyond what most of these teams bring there. The arrangement counting the most in all wins (of two alike, the one bringing more), no Pokémon twice, the next number from a bay free now and no free bay left idle; each number later counts a common geode less, so a bay waits only for a legendary geode most teams miss, or for more geodes than that. A bay draws its next tunnel at random as it leaves, never the one it goes to nor one another bay is in or goes to next. So with three bays and six tunnels, once each bay has gone, their next tunnels are sure to be the three this round leaves out (which bay gets which is chance), and the order plans those too: a tunnel's team reaching more legendary geodes than most on a later number is kept for it, to go once the bay that drew that tunnel is back. Then each number looks the same way for the three going deepest in its tunnel among the Pokémon the other numbers' teams leave, and sends them when they bring more there (with its first team gone to another number, they often beat its second). A number no bay takes waits for a bay gone before it to come back (bays kept for later numbers stay put). Work it out again after each one leaves: what follows may change. The numbers to send now are marked Now, and the free bays to keep for later numbers Keep. Apply, on a number's row, puts its three in that bay's team as picking them on the Underground screen does (taking them out of any other bay's team) and, once the game's Underground screen has been opened since the game loaded, picks the start floor too; it never sends. When the start floor could not be picked, the line says which to pick there; Apply again once that screen has been opened does it too. A bay out can be applied to once it is back; a team one of which has gone, is on a Candy Factory run or left the PC is not applied: work it out again.",
        ugAhead: 'Expeditions are numbered in the order they leave, counting from your first, not by day. What each floor holds is fixed by the number and the floor, whatever the team; the team only decides how deep it gets. Here, for each coming number, the floors of its geodes within 400 floors.',
        battle: "Work it out plays the fight many times in the game's own battle engine, on a copy of your save: nothing is saved and nothing is sent. First the chance of the current team, then the team in your PC with the best chance, in about 20 seconds at most. Teams keep to the game's rules: one of each Pokémon (of each species in Elite and leagues), neither Reshiram nor Zekrom with Kyurem, one legendary or mythical at most in Elite, and none the game keeps out of a region across a link. Apply writes the fight's team and saves, as picking it in the game does; for a gym, the main team. Legend zones count the 4 wild battles on the way; gyms start at the gym's trainers, healed. Wins is the share of 60 more runs won, and can be up to about 13 points off near 50%; a new team is offered only when it wins more of them. A current team short of a full one (five, say) is weighed filled up with the strongest that fit, so the team offered is always full. When no team wins, it is 0%, marked No team wins, and the team in your PC that comes closest (a full one, say) is still offered. Work out all works out the fights of the tab picked (a region's, for Legends and Elite) one after another; Stop stops the rest. The Raids tab holds what the game's Raids page does: Arceus, today's raids, the Candy Factory, the Pokéblock boss and the Battle Tower. Today's raid: your two and two allies with two Pokémon each, the allies being those the game offers, the friends it has loaded first, then its trainers. The boss is fought in the game's engine on a copy of your save, and the team found is the pair from your PC with the allies winning most, then taking the boss down in fewer turns (each loop throws one ball, so a faster team throws more), then with more friends. In the copy the boss's catch rate is 0, so nothing is caught, recorded or shared. Apply writes your two and the allies picked, and saves. Raids need you signed in to the game: when it has not loaded today's, or drawn the raid's trainers in your save, open it there once. Arceus: the game reckons an attack from the team's power alone (a stronger team holds longer, up to a cap), so it is worked out with the game's own reckoning, at the middle of its ±10% spread. Today's attacks left are planned together, a Pokémon attacking once a day: first as the game picks (highest power, one of each Pokémon), then swapping Pokémon between the attacks while the day's damage grows. Current is the team the game will send, its own pick when none was picked today; Apply writes the next attack's team and marks today's pick made, so the game keeps it when its World Boss page opens. The Pokéblock boss: the game settles the attack from the day and the team in order, so it is worked out with the game's own reckoning, exactly and without runs: on the same day, the same team in the same order attacks just so. The best team comes with its order, which Apply keeps. The Candy Factory: each run goes from floor 1 until the team falls, played in the game's engine on a copy of your save; teams compare by the floor reached on average. Not while a run is under way. Both need today's boss or type, which the game loads when you open them there. The Battle Tower: the game picks the team itself (of each kind the one with the highest stat total, the first six still standing; those down stay down for the run, and those more than 10 levels under the floor's level cannot go), so there is no team to find, only how far it goes: starting over from floor 1 and, with a run under way, going on from its floor with the Pokémon it has left, up to 30 runs each; nothing played sets a record, reaches the leaderboard or posts news. Hover a result for its details (runs won, a raid's turns, Arceus's spread, the boss's Pokéblocks, the furthest floor, the Tower's lowest and highest run); a Pokémon out on an expedition is faded, and hovering Apply tells when it is back.",
      },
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
  const clampStep = (v, d) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : d; };
  const idList = (v) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  const queueList = (v) => (Array.isArray(v) ? v.flatMap((e) => (e && typeof e === 'object'
    ? (Number.isInteger(+e.id) && +e.id > 0 && typeof e.reg === 'string' ? [{ id: +e.id, reg: e.reg }] : [])
    : (Number.isInteger(+e) && +e > 0 ? [+e] : []))) : []);
  const gameLang = (() => { try { return localStorage.getItem('pokecatch.lang'); } catch { return null; } })();
  const defaultLang = /^zh/.test(gameLang || navigator.language) ? 'zh' : 'en';
  let lang = oneOf(store.get('lang', defaultLang), ['zh', 'en'], defaultLang);
  // Up to v4.3 roaming legendaries and eggs had tabs of their own; they live under the hunt and shiny tabs now
  const savedTab = store.get('tab', 'chapter');
  let tab = oneOf({ roam: 'queue', eggs: 'shiny' }[savedTab] || savedTab, ['chapter', 'queue', 'dex', 'shiny', 'slots', 'mine', 'battle'], 'chapter');
  let picks = new Set(idList(store.get('picks', [])));
  let queue = queueList(store.get('queue', []));
  // One automatic mode at a time (the mode bar). A saved pair from before it keeps the queue, then the item, then the
  // step switch
  let qauto = store.get('qauto', false) === true;
  let itemAuto = store.get('itemAuto', false) === true && !qauto;
  let stepAuto = store.get('stepAuto', false) === true && !qauto && !itemAuto;
  let auto = store.get('auto', false) === true && !qauto && !itemAuto && !stepAuto;
  // The step a step replay restarts after, before the extra steps
  let stepAt = clampStep(store.get('stepAt', 5), 5);
  let extraMin = clampExtra(store.get('extraMin', 0), 0);
  let extraMax = clampExtra(store.get('extraMax', 2), 2);
  store.del('previewOpen');   // the encounter preview is gone
  let dropsOpen = store.get('dropsOpen', true) !== false;
  // The Pokédex view lives only in this page: the national Pokédex, every status
  let dexScope = 'national', dexFilter = 'all', dexQuery = '', dexType = 'all', dexForms = false, dexPage = 0, dexOpen = null;
  // Species whose wild shiny the landing steers to, and its switch
  let shinyPicks = new Set(idList(store.get('shinyPicks', [])));
  let shinyAuto = store.get('shinyAuto', false) === true;
  // Picks from what a shiny battle can be, one a battle, for the next few shinies: steering goes for a pick alone with
  // that shiny. id 0 is a pick you cancelled, which the automatic pick leaves alone; auto marks one it made. The list
  // shows the lines worth catching, or all of them, for the shiny chosen above it.
  const choiceOf = (v) => (v && Number.isInteger(v.n) && v.n >= 0 && Number.isInteger(v.id) && v.id >= 0 && typeof v.who === 'string' ? { n: v.n, id: v.id, who: v.who, ...(v.auto === true && { auto: true }) } : null);
  let shinyChoices = [store.get('shinyChoice', null)].flat().map(choiceOf).filter(Boolean);
  let shinyAutoPick = store.get('shinyAutoPick', false) === true, shinyOptN = null, shinyOptPage = 0, shinyOptAll = store.get('shinyOptAll', false) === true;
  // The switch that eats a shiny berry for a battle only a berry makes shiny, its pending click, tries and state
  let berryAuto = store.get('berryAuto', false) === true, berryQueued = null, berryRun = { n: -1, tries: 0 }, berryState = null;
  let catchQueued = null, catchRun = { n: -1, tries: 0 }, catchState = null;   // the capture berry steering eats
  let drawQueued = null, drawRun = { n: -1, key: null, tries: 0 }, drawState = null;   // the draw berries a pick needs
  let casinoView = oneOf(store.get('casinoView', 'slots'), ['slots', 'pachi'], 'slots');
  let ugFrom = Math.max(1, Math.floor(+store.get('ugFrom', 1) || 1));   // the underground forecast's start floor
  let shinyView = savedTab === 'eggs' ? 'eggs' : oneOf(store.get('shinyView', 'wild'), ['wild', 'eggs'], 'wild');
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
  // Held where it can be used. Until a new region's league joins its PC to the one before (S.link), the game keeps the
  // Pokémon of the two sides apart, and its auto capture catches a species again on the side without one; so does the
  // queue. `where`: the region, or a function of the species giving it, read only during such an expedition. Without
  // one this is inDex. The sides are read again after 300 ms, as the game rereads its own collection.
  let sideHeld = { at: 0, sets: new Map() };
  function ownedIn(id, where = curRegion) {
    if (!inDex(id)) return false;
    try {
      const G = NS.Game;
      if (!G.S.link) return true;
      const reg = typeof where === 'function' ? where(id) : where, side = G.groupOf(reg);
      if (Date.now() - sideHeld.at > 300) sideHeld = { at: Date.now(), sets: new Map() };
      let ids = sideHeld.sets.get(side);
      if (!ids) sideHeld.sets.set(side, (ids = new Set(G.collection(reg).map((m) => m.id))));
      return ids.has(id);
    } catch { return true; }
  }
  const regionName = (reg) => tr(NS.STORY.REGIONS?.find((r) => r.key === reg)?.name || reg || '');
  // A region you can enter from the game's map: its first chapter unlocked and the region opened
  const regionOpen = (reg) => { if (reg === curRegion()) return true; try { return !!NS.STORY.regionUnlocked(reg, ADV()); } catch { return false; } };
  function frontierChapter() {
    let ch = Math.min(ADV().unlocked | 0, NS.STORY.CHAPTERS.length - 1);
    while (ch > 0 && !regionOpen(regionOfCh(ch))) ch--;
    return ch;
  }
  const regCaught = (id, reg) => { try { return !!NS.Game.S.dex?.[id]?.regs?.[reg]; } catch { return false; } };
  const caughtHere = (id) => ownedIn(id);
  // ---------- Berry buffs (game v0.5.22) ----------
  // The game keeps one buff per family in S.buffs[family] = { key, until, side }, working while `until` is ahead of its
  // clock, read here on the real clock, so draws made ahead on the game's clock (shinyLater) see those working now, and
  // drawBoosts tells which still work then. One eaten on the side an unfinished link leaves from (side "from") does
  // nothing in the region the link opened. A wild draw weighs a species by the rare berry when its tier is rare, and by
  // the Pokédex berry while the species is not registered in that region's Pokédex. Read only: nothing here eats or
  // changes a buff.
  function berryMult(family, reg) {
    try {
      const G = NS.Game, b = G.S.buffs?.[family], berry = b && NS.CONFIG?.BUFF_BERRIES?.[b.key];
      if (!berry || !(b.until > G.time())) return 1;
      if (b.side === 'from' && G.S.link && G.homeKey(reg ?? curRegion()) === G.S.link.to) return 1;
      return +berry.mult > 1 ? +berry.mult : 1;
    } catch { return 1; }
  }
  const berryLeft = (family, reg) => { try { return berryMult(family, reg) > 1 ? Math.max(0, NS.Game.S.buffs[family].until - NS.Game.time()) : 0; } catch { return 0; } };
  const homeOf = (reg) => { try { return NS.Game.homeKey(reg) ?? reg; } catch { return reg; } };
  const berryOn = (reg) => berryMult('rare', reg) > 1 || berryMult('dex', reg) > 1;
  // The berry weight a species drawn in a region gets: the rare berry's when its tier is rare, times the Pokédex
  // berry's while the species is not registered there. bm sets the two (by family) for a draw at another time or with
  // berries eaten for it (drawBoosts); null takes those working now.
  function boostOf(id, reg, bm = null) {
    let rare = false;
    try { rare = NS.Game.tierOf(id)?.key === 'rare'; } catch {}
    return (rare ? (bm ? bm.rare : berryMult('rare', reg)) : 1) * (regCaught(id, homeOf(reg)) ? 1 : bm ? bm.dex : berryMult('dex', reg));
  }
  // zonePool's shares with the berries working in the chapter's region. The game weighs each species it can draw by
  // that species' boost, so every share that is on scales by its boost and the shares that are on keep their total;
  // shares that are off stay as the game reports them.
  function encounterPool(node, ch) {
    const pool = NS.Adventure.zonePool(node, ch, true, null, true) || [], reg = regionOfCh(ch);
    if (!berryOn(reg)) return pool;
    let total = 0, sum = 0;
    const w = pool.map((e) => { if (!e.on) return 0; const p = +e.pct || 0, x = p * boostOf(e.id, reg); total += p; sum += x; return x; });
    return sum > 0 ? pool.map((e, i) => (e.on ? { ...e, pct: w[i] / sum * total } : e)) : pool;
  }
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
    try { pool = encounterPool(node, ch); } catch {}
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
  // The conditions a step waits for now, or at time t
  const stepWhen = (step, t = null) => stepNeeds(step).filter((k) => !condAt(k, t));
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
      const pool = encounterPool({ ...steps[i], lv: steps[i].lv || NS.STORY.routeBand(ch, i, steps.length) }, ch);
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
  // encounter still waits for (req), and the same two for while it holds (offExp, offUpto), from the game's share for an
  // entry it leaves out, for display. st marks a spot only a fixed encounter gives, with its chance per run.
  let spotCache = { stamp: '', maps: new Map() };
  function sourceIndex(reg) {
    const adv = ADV();
    const unlocked = adv.unlocked | 0;
    let phase = '';
    try { phase = NS.DAYTIME.phase().key; } catch {}
    const stamp = [unlocked, adv.chapter, phase, Math.floor(Date.now() / 60000)].join('|');
    if (spotCache.stamp !== stamp) spotCache = { stamp, maps: new Map() };
    // Berry shares follow a berry starting or running out, and a Pokédex berry species getting registered
    const boost = berryMult('rare', reg) + ':' + berryMult('dex', reg), home = homeOf(reg), known = spotCache.maps.get(reg);
    if (known && known.boost === boost && !known.unreg.some((id) => regCaught(id, home))) return known.map;
    const map = new Map();
    const CH = NS.STORY.CHAPTERS;
    for (let ch = 0; ch <= unlocked && ch < CH.length; ch++) {
      if (!CH[ch] || CH[ch].league || regionOfCh(ch) !== reg) continue;
      const steps = (CH[ch].steps || []).filter((s) => s.kind === 'route');
      const { by } = battlesBy(ch);
      const spotOf = (id, ph) => {
        const list = map.get(id) || [];
        let r = list.find((x) => x.ch === ch);
        if (!r) { r = { ch, on: false, exp: 0, upto: 0, offExp: 0, offUpto: 0, when: new Set(), occ: [], ph }; list.push(r); map.set(id, list); }
        return r;
      };
      steps.forEach((step, i) => {
        if (step.wild === 0) return;
        // A step the clock leaves out of runs now counts its own battles towards the rate it gives while it is in
        const offBy = (by.get(step) || 0) + (stepWhen(step).length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
        for (const e of stepPool(ch, steps, i)) {
          const r = spotOf(e.id);
          if (e.on) { r.on = true; r.exp += (+step.wild || 0) * (+e.pct || 0); r.upto = Math.max(r.upto, by.get(step) || 0); }
          else {
            (e.when || []).forEach((w) => r.when.add(w)); r.occ.push({ step, need: e.need, any: e.any });
            r.offExp += (+step.wild || 0) * (+e.pct || 0); r.offUpto = Math.max(r.offUpto, offBy);
          }
        }
      });
      // Phenomenon-only spots, used where no regular encounter gives the species
      steps.forEach((step) => {
        const kind = phenomKind(step, ch);
        if (!kind) return;
        const need = stepNeeds(step), blocked = need.filter((k) => !condAt(k));
        const offBy = (by.get(step) || 0) + (blocked.length ? (+step.wild || 0) + (+step.trainers || 0) : 0);
        const add = (id, share, w) => {
          const known = map.get(id)?.find((x) => x.ch === ch);
          if (known && known.on && !known.ph) return;
          const r = known || spotOf(id, kind);
          if (w || blocked.length) {
            if (!r.on) {
              blocked.forEach((k) => r.when.add(k)); if (w) r.when.add(w); r.occ.push({ step, need, any: w ? [w] : [] });
              if (share > 0) { r.offExp += phenomRun() * share; r.offUpto = Math.max(r.offUpto, offBy); }
            }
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
        else {
          r.offExp += st.chance; r.offUpto = Math.max(r.offUpto, by.get(step) || 0);
          if (st.req.length) r.req = st.req;
          else { st.when.forEach((w) => r.when.add(w)); r.occ.push({ step, need: st.need, any: st.any }); }
        }
      }
    }
    spotCache.maps.set(reg, { map, boost, unreg: berryMult('dex', reg) > 1 ? [...map.keys()].filter((id) => !regCaught(id, home)) : [] });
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

  // ---------- Read-only encounter forecast (game v0.5.22) ----------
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
  function previewStages(id, level, ch, boosted = true, bm = null) {
    const chain = previewChain(id, level, ch), odds = NS.CONFIG.STAGE_ODDS;
    const entries = chain.map((id, i) => ({ id, p: odds[i] * (boosted ? previewBoost(id, ch, bm) : 1) }));
    const total = entries.reduce((n, e) => n + e.p, 0);
    return entries.map((e) => ({ id: e.id, p: e.p / total }));
  }
  // The berry weight a species drawn in the chapter's region gets, with the berries bm sets (those working now if null)
  const previewBoost = (id, ch, bm = null) => boostOf(id, regionOfCh(ch), bm);
  function previewBoostPool(pool, ch, bm = null) {
    if (bm ? !(bm.rare > 1 || bm.dex > 1) : !berryOn(regionOfCh(ch))) return pool;
    return pool.map((e) => ({ ...e, w: e.w * previewStages(e.id, e.max, ch, false)
      .reduce((n, s) => n + s.p * previewBoost(s.id, ch, bm), 0) }));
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
  // bm: the draw berries the battle meets (drawBoosts), those working now when null
  function previewWild(node, ch, number, bm = null) {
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
      if (kind === 'local') { encounter = previewDraw(previewBoostPool(pool, ch, bm), roll); local = true; }
      else if (kind === 'evolved') {
        const ids = pool.map((e) => (NS.EVOLUTIONS[e.id] || []).find((v) => previewInRegion(v.to, ch) && !game.isLegend(v.to))?.to).filter(Boolean);
        encounter = ids.length ? { id: ids[Math.floor(roll() * ids.length)], level: Math.min(NS.CONFIG.MAX_LEVEL, level + (NS.CONFIG.WILD_EVOLVED_LEVELS || 0)) }
          : { id: +choices[0][0], level };
      } else encounter = { id: +kind, level };
    } else {
      const myth = story.regionOf(ch).mythical;
      encounter = myth && !node.event && !node.way && roll() < story.MEW_CHANCE
        ? { id: myth.id, level: story.levelAt(ch, myth.level), myth: true }
        : previewDraw(previewBoostPool(previewPool(node, ch), ch, bm), roll);
    }
    let entries = [{ id: encounter.id, p: 1 }];
    if (node.way) entries[0].id = previewChain(encounter.id, encounter.level, node.dexCh ?? ch, true, Infinity).at(-1);
    else if (!node.event && (!node.phenom || local)) entries = previewStages(encounter.id, encounter.level, ch, true, bm);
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
  // The wild battles this run still numbers, in step order: the next number goes to the first wild node ahead whose
  // battle has not started; a free roamer's node takes none
  function numberedAhead(adv = ADV()) {
    const nodes = Array.isArray(adv?.nodes) ? adv.nodes : [], out = [];
    let n = wildNext();
    for (let i = Math.max(0, adv.node | 0); i < nodes.length; i++) {
      const node = nodes[i];
      if (node?.type !== 'wild' || (i === adv.node && adv.battle?.enemies?.[0]) || (!node.event && node.roamer && roamFree(node.roamer))) continue;
      out.push({ i, n: n++ });
    }
    return out;
  }

  // Extra steps to play after the last target, picked once per run
  const runExtra = new WeakMap();
  const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function extraFor(nodes) {
    if (!runExtra.has(nodes)) runExtra.set(nodes, randInt(Math.min(extraMin, extraMax), Math.max(extraMin, extraMax)));
    return runExtra.get(nodes);
  }
  // A new extra range applies to the run in progress at once: its roll is redone and a pending replay recomputed
  function setExtra(min, max) {
    extraMin = clampExtra(min, 0); extraMax = clampExtra(max, 0);
    store.set('extraMin', extraMin); store.set('extraMax', extraMax);
    const adv = NS && ADV();
    if (adv && Array.isArray(adv.nodes)) runExtra.delete(adv.nodes);
    cancelQueued();
    tick(true);
  }
  // A new step applies to the run in progress at once, like a new extra range
  function setStepAt(v) {
    stepAt = clampStep(v, stepAt); store.set('stepAt', stepAt);
    cancelQueued();
    tick(true);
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
  // Item steps on the current run: route items, town events, one-time finds and item phenomena. Like a target, the last
  // one is followed by the extra steps before the replay.
  function itemRun() {
    const adv = ADV(), nodes = Array.isArray(adv.nodes) ? adv.nodes : [];
    let last = -1;
    nodes.forEach((n, i) => { if (n?.type === 'item') last = i; });
    return { ch: adv.chapter, nodes, cur: Math.max(0, adv.node | 0), last, extra: extraFor(nodes) };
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
        qauto = true; auto = itemAuto = stepAuto = false;
        for (const k of ['qauto', 'auto', 'itemAuto', 'stepAuto']) store.set(k, k === 'qauto');
        saveQueue();
      }
    }
    if (!queue.some((e) => typeof e !== 'object')) return;
    const reg = curRegion();
    queue = queue.map((e) => (typeof e === 'object' ? e : { id: +e, reg }));
    saveQueue();
  }
  // Ordinary species follow the live game Pokédex, not historical capture stamps, on the side of the entry's region
  // during an expedition (ownedIn). Lost forms become pending again.
  // A roamer can only be caught once; never try to recatch one that was released.
  const isDone = (e) => (isRoamer(e.id) ? roamInfo(e.id).caught : ownedIn(e.id, e.reg));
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
  // Adding takes the form the queue hunts (queueId) and sorts the queue by place
  function enqueue(ids) {
    if (off || !NS || !ADV()) return 0;
    let added = 0;
    for (const want of ids) {
      if (!Number.isInteger(want) || want <= 0) continue;
      const id = queueId(want);
      if (inQueue(id)) continue;
      queue.push({ id, reg: queueReg(id) }); added++;
    }
    if (added) sortQueue();
    return added;
  }
  // A missing form you can get by evolving a lower form that has a source: hunt that lower form and evolve it yourself.
  // Fewest item steps first, then the lowest stage. A level-up chain always qualifies; a chain that needs an item only
  // when the form has no source of its own, so a catchable form is never swapped for a shop purchase.
  // Family links without a level or item (Porygon2, Porygon-Z) are not evolutions in this game.
  const evoLink = (id) => { const l = NS.Game.PREVO?.[id]; return l && Number.isInteger(l.from) && (l.level || l.item) ? l : null; };
  // The lowest form of a species' line, which every stage of it shares, and how many evolutions a species is from it
  const lineBase = (id) => { let b = id; for (let l = evoLink(b), k = 0; l && k < 4; l = evoLink(l.from), k++) b = l.from; return b; };
  const lineDepth = (id) => { let k = 0; for (let l = evoLink(id); l && k < 4; l = evoLink(l.from)) k++; return k; };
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
  // The nearest lower form held now on the side of a region, which can evolve before the queue brings another
  function ownedLower(id, reg) {
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (ownedIn(link.from, reg)) return link.from;
    return null;
  }
  // The form the queue hunts for a species: the lower form the same rule reaches it from, or the species itself when it
  // is held where the queue hunts it, a roamer or has no such lower form
  const queueId = (id) => (isRoamer(id) || ownedIn(id, queueReg) ? id : evolvePlan(id, hasSource(id))?.from ?? id);
  // ---------- Pokédex ----------
  // The national species in the game's regional Pokédex ranges, in its order. A form (Unown's letters, regional forms,
  // event Pokémon) belongs to its base species and is listed only with the forms switch. Ownership comes from the game's
  // own API, so daycare, underground and trading Pokémon count as they do there; an evolved descendant is not its parent.
  function dexBase(mon) {
    const id = mon.id;
    let base = id;
    try { base = NS.FORMS?.baseOf?.(id) ?? id; } catch {}
    return base === id && Number.isInteger(mon.num) && mon.num !== id ? mon.num : base;
  }
  function dexRegions() {
    const all = (NS.STORY.REGIONS || []).filter((r) => Array.isArray(r.dex));
    if (dexScope === 'national') return all;
    if (dexScope === 'open') return all.filter((r) => regionOpen(r.key));
    const key = dexScope === 'current' ? curRegion() : dexScope;
    return all.filter((r) => r.key === key);
  }
  function dexSpecies() {
    const ranges = dexRegions().map((r) => r.dex), forms = new Map(), out = [];
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id)) continue;
      const base = dexBase(mon);
      if (base !== mon.id) forms.set(base, [...(forms.get(base) || []), mon]);
    }
    for (const mon of NS.POKEDEX || []) {
      if (!Number.isInteger(mon?.id) || dexBase(mon) !== mon.id || !ranges.some(([a, b]) => mon.id >= a && mon.id <= b)) continue;
      out.push(mon);
      if (dexForms) out.push(...(forms.get(mon.id) || []));
    }
    return out;
  }
  // A number finds exactly that Pokédex number; other text searches the name in the panel's language, the game's name
  // and its key, ignoring case and accents
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function dexMatch(mon) {
    const q = dexQuery.trim().replace(/^#/, '');
    if (!q) return true;
    if (/^\d+$/.test(q)) return +q === mon.id || +q === mon.num;
    const f = fold(q);
    let name = '';
    try { name = rawName(mon.id); } catch {}
    return [name, mon.name, mon.key].some((s) => s && fold(s).includes(f));
  }
  // The rows the scope, type, status and search keep; registered means the species was ever in the game's Pokédex, held
  // that the game counts one owned, and owned that one is held where the queue hunts it (apart: only on the other side)
  function dexList() {
    const S = NS.Game.S, rows = [];
    for (const mon of dexSpecies()) {
      const id = mon.id;
      if (dexType !== 'all' && !(mon.types || NS.Game.DEX?.[id]?.types || []).includes(dexType)) continue;
      const owned = ownedIn(id, queueReg), held = owned || inDex(id), registered = !!S.dex?.[id], lost = registered && !held, apart = held && !owned;
      if (dexFilter === 'owned' ? !owned : dexFilter === 'missing' ? owned : dexFilter === 'lost' ? !lost : dexFilter === 'never' ? registered : false) continue;
      if (dexMatch(mon)) rows.push({ id, mon, owned, registered, lost, apart });
    }
    return rows;
  }
  // Where a species comes from: its best spot in its hunting region, its roaming or legend zone state, and what to queue
  // for it (itself, or a lower form you evolve). An owned species is never queued.
  function dexSource(id, owned) {
    const reg = queueReg(id), roam = isRoamer(id), r = roam ? roamInfo(id) : null, zone = roam ? null : zoneInfo(id);
    const spots = regionOpen(reg) ? roam ? roamSpots(id) : spotIndex(reg).get(id) || [] : [];
    const best = spots.reduce((a, b) => !a || spotRate(b) > spotRate(a) || (spotRate(b) === spotRate(a) && shownRate(b) > shownRate(a)) ? b : a, null);
    // A legend zone's Pokémon waits in the queue until the game opens its zone
    const huntable = roam ? r.unlocked && !r.caught && regionOpen(reg) : zone ? regionOpen(reg) && !zone.spent : spots.length > 0;
    // The species to queue for this row: its lower form when you evolve it yourself, else itself when it has a source
    const plan = owned || roam || zone ? null : evolvePlan(id, huntable);
    const add = owned ? null : plan ? plan.from : huntable ? id : null;
    return { reg, huntable, plan, add, spot: best, zone, roamerCaught: !!r?.caught, queued: add != null && inQueue(add) };
  }
  function dexEntries() { return dexList().map((r) => Object.assign(r, dexSource(r.id, r.owned))); }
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
  // For display, a spot that is off gives its rate while its conditions hold; the berry note stays with spots on now,
  // since the game reports the share of an entry it leaves out without the berries
  const shownRate = (s) => (s?.on ? spotRate(s) : s?.offExp > 0 ? s.offExp / runCost(s.offUpto) : 0);
  const rateText = (s) => { const r = shownRate(s); return r > 0 ? ' · ' + T().qRate(Math.max(1, Math.round(1 / r)), s.on && !s.st && !s.ph && berryOn(regionOfCh(s.ch))) : ''; };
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
  // Adding entries sorts the queue with the planner's own rate/overlap choice, then groups destinations: the current
  // region and chapter first. Entry regions and equal-destination order stay; unavailable sources go last in their region.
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
  // A moment's clock time, after "tomorrow" on another day than today, or than from's when given (a span's end)
  const fmtAt = (t, from = null) => {
    const d = new Date(t), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === new Date(from ?? gameNow()).toDateString() ? hm : `${T().tomorrow} ${hm}`;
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
  // The queue takes over from chapter replays, which follow targets, item steps or a set step
  const autoMode = () => (qauto ? 'queue' : itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  // While shiny landing holds a run or moves for a shiny, every other mode waits; after it, and after the queue, going
  // back to the chapter they left comes first
  const moveMode = () => (landing ? 'shiny' : homeDue() ? 'back' : autoMode());
  function canAutomate() {
    if (off) return false;
    if (isOff() || warned()) { shutDown(); return false; }
    const adv = ADV(), catchUp = NS?.CatchUp, mode = moveMode();
    if (!ownsGameLock() || !mode || !adv || document.hidden || restoring || catchUp?.held || catchUp?.pending || catchUp?.busy || adv.paused) return false;
    if (mode === 'shiny') return shinyAuto && !special(adv);
    if (mode === 'back') return !special(adv) || ownZone(adv);
    // Inside an event, League, tower or legend zone nothing moves, except the queue leaving a zone it went into
    if (special(adv)) return mode === 'queue' && ownZone(adv);
    if (mode === 'queue') return adv.capture?.on !== false || !!queuePlan().pick;
    if (mode === 'items') return itemRoutes(adv.chapter).length > 0 && !itemPaused(adv.chapter);
    if (mode === 'steps') return true;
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
    const source = ADV(), nodes = source.nodes, chapter = source.chapter, mode = moveMode();
    queued = setTimeout(() => {
      queued = null;
      try {
        // Catch registration can change between watcher ticks and this callback.
        checkCatch();
        const adv = ADV();
        if (!canAutomate() || moveMode() !== mode || adv.nodes !== nodes || adv.chapter !== chapter || !stillValid()) return;
        if (!moveTo(kind, ch)) return;
        if (mode === 'shiny' || mode === 'queue') noteHome(chapter, mode);
        replays++;
        lastSwitch = Date.now();
      } catch {}
    }, randInt(1500, 4000));
  }
  const cancelQueued = () => { clearTimeout(queued); queued = null; };

  // ---------- Back to the chapter you were on ----------
  // A chapter mode replays the chapter in front of it, and steering moves elsewhere for its own ends. Left there, the
  // mode would replay that chapter from then on, its run never ending for the game's ↻ loop to take you back. So the
  // chapter steering left is kept: { ch, to, runs, sw, who }, to being where you are while away. It follows steering's
  // moves and the game moving on at the end of a run (adv.runs counts those, a move by hand does not). Once steering
  // lets go, the move back comes first; steering on its own also goes back. The queue picks its chapters and keeps
  // none. A move by hand, or another mode, drops it: the modes work where you are.
  let landHome = store.get('landHome', null);
  const chapterSwitch = () => (itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  const homeWho = () => !!landHome && Number.isInteger(landHome.ch) && landHome.who === trainerKey();
  const homeOwned = () => (landHome.sw ?? null) === chapterSwitch() && !!(landHome.sw || shinyAuto);
  const homeDue = () => homeWho() && homeOwned() && !qauto && ADV()?.chapter === landHome.to;
  function setHome(h) {
    landHome = h;
    if (h) store.set('landHome', h); else store.del('landHome');
  }
  // After a move steering made from chapter `from`: to another chapter, or into a legend zone, which keeps its chapter.
  // A chain of moves keeps the first chapter left; a queue move drops it.
  function noteHome(from, mode) {
    const adv = ADV(), zone = !!adv.zone;
    if (adv.chapter === from && !zone) return;
    if (mode === 'queue') { setHome(null); return; }
    const ch = homeWho() && landHome.to === from ? landHome.ch : from;
    setHome(ch === adv.chapter && !zone ? null : { ch, to: adv.chapter, runs: adv.runs | 0, sw: chapterSwitch(), who: trainerKey() });
  }
  function normHome() {
    const h = landHome, adv = ADV();
    if (!h || special(adv)) return;   // an event, zone, League or tower keeps the chapter it came from
    if (!homeWho() || !homeOwned() || adv.chapter === h.ch) { setHome(null); return; }
    const runs = adv.runs | 0;
    if (adv.chapter === h.to) { if (runs !== h.runs) setHome({ ...h, runs }); return; }
    setHome(runs !== h.runs ? { ...h, to: adv.chapter, runs } : null);
  }
  function homeTick() {
    const adv = ADV(), h = landHome;
    if (special(adv) && !ownZone(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    status = T().backTo(placeName(h.ch));
    schedule('go', h.ch, () => landHome === h && homeDue());
  }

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
    const after = replayAt(r);
    if (r.cur <= after) { status = T().willReplay(after + 1); return; }
    const { nodes, ch } = r;
    schedule('restart', ch, () => {
      const rr = itemRun();
      if (rr.nodes !== nodes || rr.ch !== ch || rr.cur <= replayAt(rr)) return false;
      if (itemEmpty?.ch !== ch) itemEmpty = { ch, count: 0 };
      if (rr.last >= 0) itemEmpty.count = 0;
      else if (++itemEmpty.count >= ITEM_EMPTY_RUNS) return false;
      return true;
    });
  }
  // Step replay: once the run passes the set step plus the extra steps, restart the chapter, targets or not
  const stepReplayAt = (nodes) => stepAt - 1 + extraFor(nodes);
  function stepTick() {
    const adv = ADV();
    if (special(adv)) { cancelQueued(); status = T().special; return; }
    if (adv.paused) { cancelQueued(); status = T().gamePaused; return; }
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [], ch = adv.chapter, after = stepReplayAt(nodes);
    if (Math.max(0, adv.node | 0) <= after) { status = T().willReplay(after + 1); return; }
    schedule('restart', ch, () => { const a = ADV(); return a.nodes === nodes && a.chapter === ch && Math.max(0, a.node | 0) > stepReplayAt(nodes); });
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

  // ---------- Wild shinies (game v0.5.22) ----------
  // A wild battle of a chapter run takes the save's next number (S.wildN) as it starts; a free roamer, an event and a
  // legend zone take none. The number fixes the battle: fixedRoll('wild', n) under the region's shiny rate (doubled once
  // that region's Pokédex is complete) times the shiny berry makes it shiny, fixedRoll('wildsp', n, …) draws the species
  // from the step's table, and fixedRoll('wildcatch', n, …) shakes the one ball thrown after a won wild battle. Only the
  // evolution stage is random. Leaving the chapter while its latest wild battle is on hands the number back to the next
  // wild battle. Read only: nothing here takes a number.
  const wildNext = () => { const S = NS.Game.S; return Number.isFinite(S.wildN) ? S.wildN : Math.max(0, Math.floor(+S.stats?.battles || 0)); };
  // The number the first wild battle after a restart or chapter switch made now takes
  function wildAfterMove() {
    const b = ADV()?.battle, n = wildNext();
    return b?.kind === 'wild' && Number.isInteger(b.wk) && n === b.wk + 1 ? b.wk : n;
  }
  const shinyBase = (reg) => { try { return Math.min(1, Math.max(0, +NS.Game.shinyRate(reg) || 0)); } catch { return 0; } };
  const shinyRate = (reg) => Math.min(1, shinyBase(reg) * berryMult('shiny', reg));
  // Whether battle n is shiny in a region at the rate now, or with a shiny berry of `mult` eaten now. As in the game, one
  // eaten on the side an unfinished link leaves from does nothing once you are on the side the link opened.
  const berryFits = (reg) => { try { const L = NS.Game.S.link; return !(L?.side === 'from' && NS.Game.homeKey(reg) === L.to); } catch { return true; } };
  const shinyAt = (n, reg, mult = 1) => NS.Game.fixedRoll('wild', n) < Math.min(1, shinyBase(reg) * Math.max(berryMult('shiny', reg), mult > 1 && berryFits(reg) ? mult : 1));
  const shinyOwned = (id) => { try { return NS.Game.dexState(id, true) === 'caught'; } catch { return false; } };
  const berryKey = (family) => { try { return NS.Game.S.buffs[family].key; } catch { return null; } };
  // The strongest berry of a family, as [key, berry]
  const topBerry = (family) => Object.entries(NS.CONFIG?.BUFF_BERRIES || {})
    .filter(([, b]) => b?.family === family && +b.mult > 1).sort((a, b) => b[1].mult - a[1].mult)[0] || null;
  // The first shiny number from `from` at a rate. A scan holds until the save passes the shiny it found.
  const SHINY_SCAN = 200000;
  let shinyScans = { who: null, map: new Map() };
  function nextShiny(from, rate) {
    if (!(rate > 0) || !Number.isInteger(from)) return null;
    const who = trainerKey();
    if (shinyScans.who !== who) shinyScans = { who, map: new Map() };
    const known = shinyScans.map.get(rate);
    if (known && known.from <= from && (known.n == null ? known.from === from : from <= known.n)) return known.n;
    let n = null;
    for (let k = from; k < from + SHINY_SCAN; k++) if (NS.Game.fixedRoll('wild', k) < rate) { n = k; break; }
    shinyScans.map.set(rate, { from, n });
    return n;
  }
  // The one ball thrown after a won wild battle lands when its capture chance tops the largest of its four shake rolls
  // to the fourth power. The chance is the game's: the species' capture rate (fixed for a legendary or mythical one),
  // capped, times the capture berry; the ball makes no difference.
  const catchNeed = (n) => { let m = 0; for (let s = 0; s < 4; s++) m = Math.max(m, NS.Game.fixedRoll('wildcatch', n, s)); return m ** 4; };
  function catchChance(id, mult) {
    const C = NS.CONFIG, mon = NS.Game.DEX?.[id];
    if (!mon) return 0;
    const base = mon.legendary || mon.mythical ? C.LEGENDARY_CAPTURE_RATE / 255 : (+mon.captureRate || 0) * C.CAPTURE_BONUS / 255;
    return Math.min(C.CAPTURE_MAX * mult, base * mult) || 0;
  }
  // Wild battles an hour over the last hour this page watched; a jump (time away played at once) starts afresh
  const paceLog = [];
  function trackPace() {
    const n = wildNext(), t = Date.now(), last = paceLog.at(-1);
    if (last?.n === n) return;
    if (last && (n < last.n || n - last.n > 20 || t - last.t > 5 * 60000)) paceLog.length = 0;
    paceLog.push({ t, n });
    while (paceLog.length > 2 && t - paceLog[0].t > HOUR) paceLog.shift();
  }
  function pacePerHour() {
    const a = paceLog[0], b = paceLog.at(-1);
    return a && b.t - a.t >= 10 * 60000 && b.n - a.n >= 10 ? (b.n - a.n) / (b.t - a.t) * HOUR : 0;
  }
  // The wild shinies ahead up to the SHINY_LIST-th that every opened region gives (floor: the lowest of their rates, at
  // most base), with every battle in between shiny here (plain) or that the strongest shiny berry makes shiny here
  // (under wide). So the list reaches the same battle wherever you are, and moving to a region whose complete Pokédex
  // doubles its rate never drops the later shinies, or the picks made for them. A scan carries on as the save moves, and
  // starts over when a number is handed back or for another trainer; one is kept for each pair of rates.
  const SHINY_LIST = 3, SHINY_TURNS = 6;   // the shinies every opened region gives listed; the most shinies offered to pick for
  const shinyRuns = new Map();
  function shinyAhead(w, base, wide, floor = base) {
    if (!(floor > 0) || !Number.isInteger(w)) return [];
    const key = `${trainerKey()}|${wide}|${floor}`;
    let run = shinyRuns.get(key);
    if (!run || w < run.from) {
      if (shinyRuns.size >= 8) shinyRuns.clear();
      run = { from: w, end: w, hits: [] };
      shinyRuns.set(key, run);
    }
    run.from = w;
    run.hits = run.hits.filter((h) => h.n >= w);
    let low = run.hits.filter((h) => h.roll < floor).length;
    for (let k = Math.max(run.end, w); low < SHINY_LIST && k < w + SHINY_SCAN; k++) {
      const roll = NS.Game.fixedRoll('wild', k);
      if (roll < wide) { run.hits.push({ n: k, roll }); if (roll < floor) low++; }
      run.end = k + 1;
    }
    let seen = 0;
    return run.hits.filter((h) => seen < SHINY_LIST && (h.roll >= floor || ++seen)).map((h) => ({ n: h.n, plain: h.roll < base }));
  }
  // The opened regions where battle n is shiny at the rate now when it is not shiny in the region you are in, or null.
  // A region whose Pokédex is complete doubles its own rate, so some battles are shiny there only.
  const openRegions = () => (NS.STORY.REGIONS || []).map((r) => r.key).filter((reg) => reg && regionOpen(reg));
  function shinyElsewhere(n, mult = 1) {
    if (shinyAt(n, curRegion(), mult)) return null;
    const regs = openRegions().filter((reg) => shinyAt(n, reg, mult));
    return regs.length ? regs : null;
  }
  // The next shiny number at the rate now, the list of shinies ahead (both for the region you are in, which the berries
  // plan for), and over the same battles the shinies only another opened region gives (away): at its rate now, or only
  // with the strongest shiny berry (plain false), a complete Pokédex doubling a region's own rate. The list reaches as
  // far in every opened region.
  function shinyForecast() {
    const adv = ADV(), reg = curRegion(), w = wildNext(), base = shinyBase(reg), mult = berryMult('shiny', reg), b = adv.battle;
    const live = !special(adv) && b?.kind === 'wild' && Number.isInteger(b.wk) && b.enemies?.[0]?.shiny ? { n: b.wk, id: b.enemies[0].id } : null;
    const top = topBerry('shiny'), tm = top ? +top[1].mult || 1 : 1, regs = openRegions();
    const floor = Math.min(base, ...regs.map(shinyBase).filter((r) => r > 0));
    const any = Math.max(0, ...regs.map(shinyRate)), wide = Math.min(1, base * Math.max(mult, tm));
    const anyWide = Math.max(any, ...regs.map((r) => Math.min(1, shinyBase(r) * Math.max(berryMult('shiny', r), berryFits(r) ? tm : 1))));
    const away = (h) => {
      const now = shinyElsewhere(h.n), berry = !now && !shinyAt(h.n, reg, tm) && shinyElsewhere(h.n, tm);
      return now ? { n: h.n, plain: true, away: now } : berry ? { n: h.n, plain: false, away: berry } : null;
    };
    return {
      w, base, live, top, now: nextShiny(w, Math.min(1, base * mult)), active: mult > 1 ? berryKey('shiny') : null, left: berryLeft('shiny', reg),
      ahead: shinyAhead(w, base, wide, floor),
      away: any > shinyRate(reg) || anyWide > wide ? shinyAhead(w, base, anyWide, floor).map(away).filter(Boolean) : [],
    };
  }
  // The shiny list: the shinies ahead here, with those only another opened region gives up to its last row
  function shinyList(f) {
    const list = new Map(f.ahead.map((h) => [h.n, h]));
    for (const h of f.away) if (!f.ahead.length || h.n < f.ahead.at(-1).n) list.set(h.n, { ...list.get(h.n), ...(list.has(h.n) ? { away: h.away } : h) });
    return [...list.values()].sort((a, b) => a.n - b.n);
  }
  // When to eat the strongest shiny berry for battle h, which only a berry makes shiny. The active berry covers it when it
  // makes that battle shiny and, at the recent pace, lasts until then. Otherwise eat late (eatSpan), so the berry's time
  // runs on past h. Another of the same berry adds its time to the active one.
  const BERRY_BLIND = 5, BERRY_LEAD = 5, BERRY_NEAR = 3;
  // How many battles ahead of one to eat a berry for it: BERRY_LEAD minutes at the recent pace but no fewer than
  // BERRY_NEAR battles, and never more than a berry eaten then lasts with a tenth to spare; BERRY_BLIND with no pace yet
  const eatSpan = (pace) => (pace ? Math.min(Math.floor(pace * (+NS.CONFIG?.BUFF_MIN || 60) / 60 * 0.9), Math.max(BERRY_NEAR, Math.ceil(pace * BERRY_LEAD / 60))) : BERRY_BLIND);
  function berryWhen(h, f, pace) {
    const k = h.n - f.w, span = eatSpan(pace);
    const covered = [curRegion(), ...(h.away || [])].some((reg) => shinyAt(h.n, reg)) && (!pace || f.left >= k / pace * HOUR);
    return { n: h.n, covered, now: !covered && k <= span, at: h.n - span };
  }
  // A battle only a shiny berry makes shiny gets a berry eaten for it with the berry switch on, or when you picked for it
  // with steering on
  const berryFor = (n) => berryAuto || (shinyAuto && choiceFor(n) != null);
  // The battles a berry gets eaten for, the first first: those only a berry makes shiny here, and while steering is on
  // (it goes there) those only a berry makes shiny in another opened region
  const berryAims = (f) => (f.top ? [...f.ahead, ...(shinyAuto ? f.away : [])].filter((x) => !x.plain && berryFor(x.n)).sort((a, b) => a.n - b.n) : []);
  // The shiny that steering and the where list plan for: the next one at the rate now, here or only in another opened
  // region, or, with a berry held, the first battle ahead only the strongest shiny berry makes shiny that gets one eaten
  // for it (berryAims) when it comes first, at the berry's rate, since one is eaten before it comes
  function landNext() {
    const f = shinyForecast(), reg = curRegion(), away = f.away.find((x) => x.plain)?.n ?? null;
    const now = f.now == null || (away != null && away < f.now) ? away : f.now;
    const h = berryAims(f).find((x) => !shinyAt(x.n, reg));
    let have = 0;
    if (h) { try { have = +NS.Game.itemCount(f.top[0]) || 0; } catch {} }
    if (h && have > 0 && (now == null || h.n < now)) return { n: h.n, mult: +f.top[1].mult || 1, berry: f.top[0] };
    return now == null ? null : { n: now, mult: 1, berry: null };
  }
  // The step of this run where the next wild shiny comes (i -1 when it is not on this run, with the regions it is shiny
  // in when that is not this one), or the shiny battle on now
  function shinyStep(adv = ADV()) {
    try {
      if (!adv || special(adv)) return null;
      const b = adv.battle;
      if (b?.kind === 'wild' && Number.isInteger(b.wk) && b.enemies?.[0]?.shiny) return { i: adv.node | 0, n: b.wk };
      const next = landNext();
      if (!next) return null;
      if (!shinyAt(next.n, regionOfCh(adv.chapter), next.mult)) return { i: -1, n: next.n, away: shinyElsewhere(next.n, next.mult) || [] };
      return numberedAhead(adv).find((x) => x.n === next.n) || { i: -1, n: next.n };
    } catch { return null; }
  }

  // ---------- Shiny landing ----------
  // A fresh run numbers its wild battles in step order, so restarting or switching chapters at the right moment picks the
  // step, and so the table, the shiny number draws from. A shiny met on the wrong species can be met again: leaving during
  // its battle hands the number back. Moves are the map's own buttons, paced like every other move. A phenomenon, roamer
  // or item step can still shift a fresh run, so every tick plans again from the run the game actually built.
  const LAND_AHEAD = 40;     // more wild battles than a fresh run of any chapter holds
  const LAND_TRIES = 10;     // moves for one shiny number before leaving it be
  const LAND_MARGIN = 0.05;  // the run in progress keeps a shiny unless a move gives a target this much more often
  let landing = null;        // the plan holding the run or moving for a shiny this tick
  let landRun = { n: -1, moves: 0 };
  // The species steering goes for at battle n: the pick made for it, or the targets. A pick is over once its battle has
  // passed, or on another trainer's save.
  const choiceAt = (n) => shinyChoices.find((c) => c.n === n && c.who === trainerKey()) || null;
  const choiceFor = (n) => choiceAt(n)?.id || null;
  // A pick steering found no place for this tick gives way to the targets (pickOff: its battle)
  let pickOff = -1;
  const landIds = (n) => { const id = n === pickOff ? null : choiceFor(n); return id ? new Set([id]) : shinyPicks; };
  function saveChoices(list) {
    shinyChoices = list.sort((a, b) => a.n - b.n);
    if (list.length) store.set('shinyChoice', list); else store.del('shinyChoice');
  }
  const setChoice = (n, c) => saveChoices([...shinyChoices.filter((x) => x.n !== n), ...(c ? [c] : [])]);
  function normChoice() {
    const who = trainerKey(), w = wildAfterMove(), keep = shinyChoices.filter((c) => !(who && c.who !== who) && c.n >= w);
    if (keep.length < shinyChoices.length) saveChoices(keep);
  }
  // A veiled draw (a ghost before the Silph Scope) cannot be caught
  const veiledOn = (node, id) => { try { return !!node?.veil?.some((k) => NS.Game.DEX[id].types.includes(k)) || !!node?.veilIds?.includes(id); } catch { return false; } };
  // The capture berry battle n meets: the active one while, at the recent pace, it lasts until then
  function captureAt(n, reg) {
    const m = berryMult('capture', reg), pace = pacePerHour();
    return m > 1 && pace && berryLeft('capture', reg) < (n - wildNext()) / pace * HOUR ? 1 : m;
  }
  // ---------- Draw berries ----------
  // The rare and Pokédex berries change which species a wild battle draws, not whether it is shiny: the game weighs the
  // table by them as the battle starts. Battle n meets, in a region, each one working now while it lasts until then (at
  // the recent pace, and no sooner than `after` ms from now for a draw at a later moment), and the berries eaten for it
  // (draws, their keys), unless eaten on the side an unfinished link leaves from, where they do nothing in the region it
  // opened.
  const DRAW_FAMILIES = ['rare', 'dex'];
  function drawBoosts(n, reg, draws = [], after = 0) {
    const pace = pacePerHour(), wait = Math.max(after, pace ? Math.max(0, n - wildNext()) / pace * HOUR : 0), out = {};
    for (const f of DRAW_FAMILIES) { const m = berryMult(f, reg); out[f] = m > 1 && berryLeft(f, reg) <= wait ? 1 : m; }
    for (const key of draws) {
      const b = NS.CONFIG?.BUFF_BERRIES?.[key];
      if (b && DRAW_FAMILIES.includes(b.family) && berryFits(reg)) out[b.family] = Math.max(out[b.family], +b.mult || 1);
    }
    return out;
  }
  const heldCount = (key) => { try { return Math.max(0, +NS.Game.itemCount(key) || 0); } catch { return 0; } };
  // The draw berries to list what battle n gives with: of each family the strongest in the bag, when it weighs the draw
  // more than what battle n meets; each alone, then both. The first, none.
  function drawWorlds(n) {
    const keys = [], meets = drawBoosts(n, curRegion());
    for (const f of DRAW_FAMILIES) {
      const top = topBerry(f);
      if (top && heldCount(top[0]) > 0 && +top[1].mult > meets[f]) keys.push(top[0]);
    }
    return [[], ...keys.map((k) => [k]), ...(keys.length > 1 ? [keys] : [])];
  }
  // The draw berries steering can eat for battle n: those its pick needs, in the bag, with steering on
  const landDraw = (n) => (shinyAuto && n !== pickOff ? (choiceAt(n)?.draws || []).filter((k) => heldCount(k) > 0) : []);
  // Steering eats the strongest capture berry for a shiny whose one ball needs it: with its switch on and one held
  const landEats = () => { try { const top = topBerry('capture'); return shinyAuto && !!top && +NS.Game.itemCount(top[0]) > 0; } catch { return false; } };
  // Whether the one ball after battle n catches a species: with the capture berry it meets (ok), only after the
  // strongest capture berry (berry), and whether steering eats that one for it (eat)
  function catchOdds(id, n, reg, eat = landEats()) {
    const need = catchNeed(n), top = topBerry('capture'), ok = catchChance(id, captureAt(n, reg)) > need;
    const berry = !ok && top && catchChance(id, top[1].mult) > need ? top[0] : null;
    return { ok, berry, eat: !!berry && eat };
  }
  // What battle n gives on a node, with the draw berries it meets and those eaten for it (draws): its draw, each species
  // with catchOdds, a veiled one caught by nothing; and in it the species steering goes for (hits). p adds up those
  // caught, with the capture berry steering eats.
  function landOdds(node, ch, n, draws = []) {
    const reg = regionOfCh(ch);
    let r = null;
    try { r = previewWild(node, ch, n, drawBoosts(n, reg, draws)); } catch {}
    if (!r?.entries?.length) return { p: 0, hits: [], entries: [] };
    const ids = landIds(n), eat = landEats();
    const entries = r.entries.map((e) => (veiledOn(node, e.id) ? { ...e, ok: false, berry: null, eat: false, veiled: true } : { ...e, ...catchOdds(e.id, n, reg, eat) }));
    const hits = entries.filter((e) => ids.has(e.id) && !e.veiled);
    return { p: hits.reduce((s, e) => s + (e.ok || e.eat ? e.p : 0), 0), hits, entries };
  }
  // A chapter's wild battles in the order a run built now (or at time t) numbers them: each route step on then, once
  // per wild Pokémon
  function freshWilds(ch, t = null) {
    const c = NS.STORY.CHAPTERS[ch], out = [];
    if (!c || c.league) return out;
    const routes = (c.steps || []).filter((s) => s.kind === 'route');
    routes.forEach((step, i) => { if (!stepWhen(step, t).length) for (let k = 0; k < (+step.wild || 0); k++) out.push({ step, i, len: routes.length }); });
    return out;
  }
  // The node such a run puts a route step's wild Pokémon on, field by field as the game builds it
  function routeNode(ch, { step, i, len }) {
    const node = { name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene, indoor: step.indoor, climate: step.climate, habitat: step.habitat, loot: step.loot, ch };
    if (step.tides || step.tide) node.tides = true;
    const lv = step.lv || NS.STORY.routeBand(ch, i, len);
    if (lv) node.lv = lv;
    if (step.species) node.species = step.species;
    if (step.veil && !ADV().gifts?.[step.veil.after]) { node.veil = step.veil.types || []; node.veilIds = step.veil.ids; }
    return { ...node, type: 'wild', areas: step.areas };
  }
  // Kept a minute, by battle, the species steering goes for and the draw berries counted on
  let landCache = { key: '', map: new Map() };
  function landOddsAt(ch, at, n, draws = []) {
    let key = '';
    try { key = [Math.floor(Date.now() / 60000), NS.DAYTIME?.phase?.().key, JSON.stringify(NS.Game.S.buffs || {}), landEats()].join('|'); } catch {}
    if (landCache.key !== key) landCache = { key, map: new Map() };
    const k = [n, [...landIds(n)].join(), draws.join(), ch, at.i].join('|');
    if (!landCache.map.has(k)) landCache.map.set(k, landOdds(routeNode(ch, at), ch, n, draws));
    return landCache.map.get(k);
  }
  // Chapters whose route steps can give one of the species now (any species when ids is null), from the minute-cached
  // source index; never a League, nor where a roamer would take one of the run's wild nodes
  function landChapters(ids = shinyPicks) {
    const out = new Set(), roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id)));
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      const idx = spotIndex(key);
      for (const spots of ids ? [...ids].map((id) => idx.get(id) || []) : idx.values()) {
        for (const s of spots) if (s.on && !s.st && !s.ph && !roamAt.has(s.ch) && !NS.STORY.CHAPTERS[s.ch]?.league) out.add(s.ch);
      }
    }
    return [...out].sort((a, b) => a - b);
  }
  // The next shiny number and where it lands: on this run (stay), on a fresh run of a chapter started now (move), or on
  // one started later, once only j battles are left before it (later), each the place that gives its goal most often.
  // The goal is the first target, or the first two and so on, as soon as the best place for them lands the shiny more
  // likely than not within the tries left; all targets when none does. So earlier targets come first, and a later one
  // takes over once an earlier one is out of reach. A shiny battle on now keeps its number when the run is left.
  // A pick made for that shiny stands in for the targets.
  const goalP = (o, goal) => o.hits.reduce((s, e) => s + ((e.ok || e.eat) && goal.has(e.id) ? e.p : 0), 0);
  function landGoal(opts, picks, left) {
    const ids = [...picks];
    for (let k = 1; k < ids.length; k++) {
      const goal = new Set(ids.slice(0, k)), p = Math.max(0, ...opts.map((o) => goalP(o, goal)));
      if (1 - (1 - p) ** left >= 0.5) return goal;
    }
    return new Set(ids);
  }
  function landPlan() {
    const adv = ADV();
    if ((!shinyPicks.size && !shinyChoices.length) || !adv || special(adv)) return null;
    const w = wildNext(), b = adv.battle;
    const live = b?.kind === 'wild' && Number.isInteger(b.wk) && b.wk === w - 1 && b.enemies?.[0]?.shiny ? b.enemies[0] : null;
    const next = live ? { n: b.wk, mult: 1, berry: null } : landNext();
    if (!next) return null;
    const ids = landIds(next.n);
    if (!ids.size) return null;
    // A pick needing draw berries is planned without them first, and counts on them (draws) only when no place lands it
    // otherwise; never for a battle on now, its species drawn
    const draws = live ? [] : landDraw(next.n), plan = landWith(adv, w, live, next, ids, []);
    return draws.length && ![plan.stay, plan.move, plan.later].some((o) => o?.g > 0) ? landWith(adv, w, live, next, ids, draws) : plan;
  }
  function landWith(adv, w, live, next, ids, draws) {
    const n = next.n, plan = { n, w, live, ids, draws, berry: next.berry, far: n - w > LAND_AHEAD, stay: null, move: null, later: null, goal: new Set(ids) };
    const at = live || plan.far ? null : numberedAhead(adv).find((x) => x.n === n);
    if (at && shinyAt(n, regionOfCh(adv.chapter), next.mult)) plan.stay = { i: at.i, ...landOdds(adv.nodes[at.i], adv.chapter, n, draws) };
    // A move now puts the shiny at index d of the fresh run, a restart once j battles are left at index j
    const d = n - wildAfterMove(), moves = [], later = [];
    for (const ch of landChapters(ids)) {
      if (!shinyAt(n, regionOfCh(ch), next.mult)) continue;
      const list = freshWilds(ch);
      for (let j = Math.min(d, list.length - 1); j >= 0; j--) {
        const o = landOddsAt(ch, list[j], n, draws);
        if (o.p > 0) (j === d ? moves : later).push({ ch, step: list[j].step, j, ...o });
      }
    }
    plan.goal = landGoal([...(plan.stay ? [plan.stay] : []), ...moves, ...later], ids, Math.max(1, LAND_TRIES - (landRun.n === n ? landRun.moves : 0)));
    if (plan.stay) plan.stay.g = goalP(plan.stay, plan.goal);
    for (const o of moves) {
      const g = goalP(o, plan.goal), best = plan.move;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter))) plan.move = { ...o, g };
    }
    // Of equal places ahead, this chapter's first, then the first one the battles reach
    for (const o of later) {
      const g = goalP(o, plan.goal), best = plan.later;
      if (g > 0 && (!best || g > best.g + 1e-9 || (g > best.g - 1e-9 && o.ch === adv.chapter && best.ch !== adv.chapter))) plan.later = { ...o, g };
    }
    return plan;
  }
  const pctText = (p) => `${Math.round(p * 1000) / 10}%`;
  const whoText = (o) => o.hits.filter((e) => e.ok || e.eat).map((e) => rawName(e.id) + (e.p < 0.9995 ? ' ' + pctText(e.p) : '')).join(' / ');
  function liveCatchable(plan) {
    const adv = ADV(), c = catchOdds(plan.live.id, plan.n, curRegion());
    return !veiledOn(adv.nodes?.[adv.node | 0], plan.live.id) && (c.ok || c.eat);
  }
  // What steering does with a plan: hold a shiny on now that it goes for (here), or leave it to meet it again where a
  // fresh run gives a target (reroll); hold this run (stay); restart or switch now (move). While a better landing is
  // still ahead it goes to that chapter (go), starts it again once its run has no wild battle left before the shiny, so
  // the game does not move on to the next chapter (keep), and waits there (wait). none: nothing in reach.
  function landAct(plan) {
    const adv = ADV(), { live, stay, move, later, goal } = plan;
    if (live) {
      if (plan.ids.has(live.id) && (!move || (goal.has(live.id) && liveCatchable(plan)))) return { kind: 'here', o: { hits: [{ id: live.id, p: 1, ...catchOdds(live.id, plan.n, curRegion()) }] } };
      return move ? { kind: 'reroll', ch: move.ch, o: move } : { kind: 'none' };
    }
    if (later && later.g > Math.max(stay?.g || 0, move?.g || 0) + LAND_MARGIN) {
      if (later.ch !== adv.chapter) return { kind: 'go', ch: later.ch, o: later };
      const b = adv.battle;
      if (!numberedAhead(adv).length && !(b?.kind === 'wild' && b.enemies?.[0])) return { kind: 'keep', ch: later.ch, o: later };
      return { kind: 'wait', o: later };
    }
    if (stay && stay.g > 0 && stay.g >= (move?.g || 0) - LAND_MARGIN) return { kind: 'stay', o: stay };
    return move ? { kind: 'move', ch: move.ch, o: move } : { kind: 'none' };
  }
  // Hold this run while the shiny lands on a target, move where it does, or get ready for a landing still ahead. Other
  // modes wait meanwhile.
  function landTick() {
    try { normShinyPicks(); } catch {}
    const t = T(), adv = ADV(), done = landRun.n;
    catchState = drawState = null;
    // The shiny planned before is over once the save passes it and its battle has ended:
    // name it when the game caught a target or the pick with it, even if no further shiny is in reach
    if (done >= 0 && wildNext() > done && !(adv.battle?.kind === 'wild' && adv.battle.wk === done)) {
      landRun = { n: -1, moves: 0 };
      const mon = NS.Game.S.mons?.find((m) => m?.wk === done && m.shiny), picked = choiceFor(done);
      normChoice();
      if (mon && shinyPicks.delete(mon.id)) { store.set('shinyPicks', [...shinyPicks]); announce(t.shGot(rawName(mon.id))); return; }
      if (mon && mon.id === picked) { announce(t.shGotPick(rawName(mon.id))); return; }
    }
    normChoice();
    try { autoChoose(); } catch {}
    pickOff = -1;
    let plan = landPlan();
    if (!plan) return;
    if (landRun.n !== plan.n) landRun = { n: plan.n, moves: 0 };
    if (plan.far) {
      const to = plan.later && plan.later.ch !== adv.chapter ? placeName(plan.later.ch) : null;
      status = plan.berry ? t.shFarBerry(plan.n, plan.n - plan.w, LAND_AHEAD, itemName(plan.berry), to) : t.shFar(plan.n, plan.n - plan.w, LAND_AHEAD, to);
      return;
    }
    if (ADV().capture?.on === false) { status = t.shCapOff; return; }
    if (landRun.moves >= LAND_TRIES) { status = t.shGaveUp(plan.n, landRun.moves); return; }
    let a = landAct(plan);
    // A pick no place can catch now gives way to the targets, and takes over again as soon as it can be caught
    if (a.kind === 'none' && choiceFor(plan.n) && shinyPicks.size) {
      pickOff = plan.n;
      const alt = landPlan();
      if (alt && !alt.far) { plan = alt; a = landAct(alt); }
    }
    if (a.kind === 'none') { status = t.shNoWay(plan.n); return; }
    landing = plan;
    try { catchTick(plan, a.o); } catch { catchState = null; }
    try { drawTick(plan); } catch { drawState = null; }
    if (a.kind === 'here' || a.kind === 'stay' || a.kind === 'wait') {
      cancelQueued();
      status = a.kind === 'here' ? t.shHere(rawName(plan.live.id)) : a.kind === 'stay' ? t.shStay(plan.n, a.o.i + 1, whoText(a.o)) : t.shWait(plan.n, plan.n - plan.w, a.o.j, whoText(a.o));
      return;
    }
    status = a.kind === 'reroll' ? t.shReroll(rawName(plan.live.id), placeName(a.ch)) : a.kind === 'go' ? t.shGoWait(placeName(a.ch), whoText(a.o))
      : a.kind === 'keep' ? t.shKeep : t.shMove(placeName(a.ch), whoText(a.o));
    landMove(plan, a);
  }
  // The move is checked again when it fires: the same shiny number and the same move to the same chapter. Moves that
  // land the shiny count toward its tries; going ahead to a chapter and keeping it there do not.
  function landMove(plan, a) {
    const { n } = plan, { kind, ch } = a;
    schedule(ch === ADV().chapter ? 'restart' : 'go', ch, () => {
      const p = landPlan();
      if (!p || p.far || p.n !== n || landRun.n !== n || landRun.moves >= LAND_TRIES) return false;
      const b = landAct(p);
      if (b.kind !== kind || b.ch !== ch) return false;
      if (kind === 'move' || kind === 'reroll') landRun.moves++;
      return true;
    });
  }
  function toggleShinyPick(id) {
    if (!Number.isInteger(id) || id <= 0) return;
    if (!shinyPicks.delete(id)) shinyPicks.add(id);
    store.set('shinyPicks', [...shinyPicks]);
    landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // Picking a species from what a shiny can be steers for it alone with that shiny, counting on the draw berries its row
  // needs (draws), which steering eats in time; picking it again cancels it
  function chooseShiny(id, n, draws = []) {
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(n) || n < 0) return;
    const who = trainerKey(), keep = draws.filter((k) => DRAW_FAMILIES.includes(NS.CONFIG?.BUFF_BERRIES?.[k]?.family));
    setChoice(n, choiceFor(n) !== id ? { n, id, who, ...(keep.length ? { draws: keep } : {}) } : shinyAutoPick ? { n, id: 0, who } : null);
    if (landRun.n === n) landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // With the switch on, the next shiny within LAND_AHEAD battles that has no pick and lands on no target gets one: of
  // what it can be in reach whose one ball holds, or holds after a capture berry in the bag, the guide's best-ranked
  // recommendation, never one only draw berries give. It stays while it stays in reach; you can change or cancel it.
  function autoChoose() {
    const next = shinyAutoPick ? landNext() : null;
    if (!next || next.n - wildNext() > LAND_AHEAD) return;
    const c = choiceAt(next.n);
    if (c && !c.auto) return;
    const r = shinyRows(next.n, next.mult), can = r.rows.filter((o) => (o.ok || o.eat) && !o.draws);
    if (c && can.some((o) => o.base === r.pick)) return;
    const best = can.some((o) => o.target != null) ? null : can.filter((o) => o.rec).sort((a, b) => a.rec.rank - b.rec.rank)[0];
    if (best || c) setChoice(next.n, best ? { n: next.n, id: best.id, who: trainerKey(), auto: true } : null);
  }
  function setShinyAutoPick(on) {
    shinyAutoPick = on; store.set('shinyAutoPick', on);
    if (!on) saveChoices(shinyChoices.filter((c) => c.id > 0 && !c.auto));
    cancelQueued();
    tick(true);
  }
  function setShinyAuto(on) {
    shinyAuto = on; cancelQueued(); clearTimeout(catchQueued); catchQueued = null; catchRun = { n: -1, tries: 0 }; landRun = { n: -1, moves: 0 }; notice = '';
    clearTimeout(drawQueued); drawQueued = null; drawRun = { n: -1, key: null, tries: 0 };
    store.set('shinyAuto', shinyAuto); syncControls(); tick(true);
  }
  // ---------- Shiny berry ----------
  // For the first battle ahead that only a berry makes shiny and gets one (berryFor: the berry switch on, or a pick for it
  // with steering on), eats the strongest shiny berry when berryWhen says so: it clicks that berry in the game's
  // Consumables box after the usual 1.5–4 second wait, so the game's own handler eats it with its own checks. One
  // battle gets two tries at most.
  const BERRY_TRIES = 2;
  const berryCell = (key) => document.querySelector(`#bag-panel .bag-cell[data-k="${key}"]`);
  function berryDue() {
    const f = shinyForecast(), h = berryAims(f)[0];
    return h ? { f, ...berryWhen(h, f, pacePerHour()) } : null;
  }
  function berryTick() {
    berryState = null;
    const adv = ADV(), CU = NS.CatchUp;
    if ((!berryAuto && !shinyAuto) || special(adv) || adv.paused || CU?.held || CU?.pending || CU?.busy) return;
    const d = berryDue();
    if (!d) return;
    const key = d.f.top[0], say = (k, n = d.n) => { berryState = { k, n }; };
    if (d.covered) return say('lasts');
    if (!d.now) return say('at', d.at);
    let have = 0;
    try { have = +NS.Game.itemCount(key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (berryRun.n === d.n && berryRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(key)) return say('nobag');
    say('soon');
    if (berryQueued) return;
    berryQueued = setTimeout(() => {
      berryQueued = null;
      try {
        if (off || !ownsGameLock() || document.hidden || special(ADV())) return;
        const again = berryDue(), cell = again && berryCell(again.f.top[0]);
        if (!cell || again.n !== d.n || !again.now) return;
        berryRun = { n: d.n, tries: berryRun.n === d.n ? berryRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  function setBerryAuto(on) {
    berryAuto = on; clearTimeout(berryQueued); berryQueued = null; berryRun = { n: -1, tries: 0 };
    store.set('berryAuto', berryAuto); tick(true);
  }
  // ---------- Capture berry for steering ----------
  // When the shiny steering goes for needs the strongest capture berry for its one ball, the steering switch eats one the
  // shiny berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // BERRY_LEAD minutes away at the recent pace but no fewer than BERRY_NEAR battles (within BERRY_BLIND while no pace is
  // known), and at once while that battle is on. A berry eaten then lasts its hour past the battle. Two tries a shiny.
  function catchDue(plan, o) {
    const top = topBerry('capture');
    if (!top || !o?.hits?.some((e) => e.eat && (plan.live ? plan.ids : plan.goal).has(e.id))) return null;
    const k = plan.n - plan.w, span = eatSpan(pacePerHour());
    return { key: top[0], n: plan.n, now: !!plan.live || k <= span, at: plan.n - span };
  }
  function catchTick(plan, o) {
    const due = catchDue(plan, o);
    if (!due) return;
    const say = (k, n = due.n) => { catchState = { k, n, key: due.key }; };
    if (!due.now) return say('at', due.at);
    let have = 0;
    try { have = +NS.Game.itemCount(due.key) || 0; } catch {}
    if (!(have > 0)) return say('none');
    if (catchRun.n === due.n && catchRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (catchQueued) return;
    catchQueued = setTimeout(() => {
      catchQueued = null;
      try {
        if (off || !shinyAuto || !ownsGameLock() || document.hidden || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? catchDue(p, a.o) : null;
        const cell = again && again.now && again.n === due.n && berryCell(again.key);
        if (!cell) return;
        catchRun = { n: due.n, tries: catchRun.n === due.n ? catchRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  // ---------- Draw berries for a pick ----------
  // A pick only draw berries give, planned with them, has steering eat each one battle n does not meet yet the capture
  // berry's way: by its cell in the game's Consumables box after the usual 1.5–4 second wait, once the battle is
  // eatSpan battles away, so the berry still works as the battle starts and its species is drawn. Two tries a berry and
  // shiny.
  function drawDue(plan) {
    if (plan.live || !plan.draws?.length) return null;
    const meets = drawBoosts(plan.n, curRegion()), B = NS.CONFIG.BUFF_BERRIES;
    const key = plan.draws.find((k) => meets[B[k].family] < +B[k].mult);
    if (!key) return null;
    const span = eatSpan(pacePerHour());
    return { key, n: plan.n, now: plan.n - plan.w <= span, at: plan.n - span };
  }
  function drawTick(plan) {
    const due = drawDue(plan);
    if (!due) return;
    const say = (k, n = due.n) => { drawState = { k, n, key: due.key }; }, same = (r) => r.n === due.n && r.key === due.key;
    if (!due.now) return say('at', due.at);
    if (!(heldCount(due.key) > 0)) return say('none');
    if (same(drawRun) && drawRun.tries >= BERRY_TRIES) return say('failed');
    if (!berryCell(due.key)) return say('nobag');
    say('soon');
    if (drawQueued) return;
    drawQueued = setTimeout(() => {
      drawQueued = null;
      try {
        if (off || !shinyAuto || !ownsGameLock() || document.hidden || special(ADV())) return;
        const p = landPlan(), a = p && !p.far ? landAct(p) : null, again = a && a.kind !== 'none' ? drawDue(p) : null;
        const cell = again && again.now && same(again) && berryCell(again.key);
        if (!cell) return;
        drawRun = { n: due.n, key: due.key, tries: same(drawRun) ? drawRun.tries + 1 : 1 };
        cell.click();
      } catch {}
    }, randInt(1500, 4000));
  }
  // Every species battle n can be where steering can still put it, with the draw berries eaten for it (draws): on this
  // run, or on a fresh run of any chapter steering uses, at a step a restart can still give n (reach). Each species keeps
  // its best place: in reach, the one ball holding, then the larger share; places counts those in reach.
  function shinyOptions(n, mult = 1, draws = []) {
    const adv = ADV(), out = new Map(), d = n - wildAfterMove();
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0);
    const add = (o, place) => {
      for (const e of o.entries) {
        if (e.veiled) continue;
        const x = { ...e, ...place }, b = out.get(e.id), places = (b?.places || 0) + (place.reach ? 1 : 0);
        if (!b || score(x) > score(b) || (score(x) === score(b) && x.p > b.p + 1e-9)) out.set(e.id, { ...x, places });
        else b.places = places;
      }
    };
    const at = adv && !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) add(landOdds(adv.nodes[at.i], adv.chapter, n, draws), { ch: adv.chapter, stay: at.i, reach: true });
    for (const ch of landChapters(null)) {
      if (!shinyAt(n, regionOfCh(ch), mult)) continue;
      const list = freshWilds(ch);
      list.forEach((w, k) => {
        if (k && list[k - 1].step === w.step) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        add(landOddsAt(ch, w, n, draws), { ch, step: w.step, from: k, to, reach: k <= d });
      });
    }
    return [...out.values()];
  }
  // ---------- What a shiny can be later ----------
  // The game draws a wild battle's species as the battle starts, from its step's table as the game's clock has it then:
  // the time of day and the step's weather that hour (drawn from a fixed seed, so known ahead) change the table, and so
  // the species the battle's fixed roll lands on, while day and night routes and rooms open only at low tide change
  // which steps a fresh run holds. So the draws are made again at each moment of the next 24 hours where one of those
  // changes (changeTimes), on the game's clock: Game.setClock, put back before anything else runs, and only while the
  // game has not set its clock itself (as it does catching up). The berries battle n meets there are those working now
  // that last until then, and a moment one runs out is one more change (drawBoosts). In a chapter, a moment whose time of
  // day, tide, step weathers and berries match one made already gives the same, and one matching now what shinyOptions
  // gives. Past a change of season, a step whose habitat changes with the seasons is left out (the game's
  // habitat tables read the season off the real clock), and so is this run's step once a roamer in its chapter moves on
  // (its weather goes with it). Each species in reach keeps its earliest moment and place, the moments right after it
  // that still give it there (until: null past the 24 hours), and what differs there from now: the time of day, the
  // step's weather ('clear' for none) or the tide. A step's draw is kept while what it reads stays (the battle, the
  // berries eaten, the chapters unlocked, the region, a link, Pokédex registrations), so a new minute or battle only
  // reads the weather and tides again.
  let shinyLaterDraws = { key: '', map: new Map() }, shinyLaterCache = { key: '', nodes: null, val: [] };
  function shinyLater(n, mult = 1) {
    const G = NS.Game, S = G.S, adv = ADV(), CH = NS.STORY.CHAPTERS, catchUp = NS.CatchUp;
    if (!adv || G.inSandbox?.() || catchUp?.busy || catchUp?.pending || Math.abs(G.now() - G.time()) > 1000) return [];
    const now = gameNow(), d = n - wildAfterMove(), at = !special(adv) ? numberedAhead(adv).find((x) => x.n === n) : null;
    const buffs = Object.entries(S.buffs || {}).filter(([, b]) => b?.until > G.time()).map(([f, b]) => `${f}:${b.key}:${b.side || ''}`).join();
    const regs = Object.values(S.dex || {}).reduce((s, x) => s + Object.keys(x?.regs || {}).length, 0);
    const drawKey = [trainerKey(), n, adv.unlocked | 0, curRegion(), buffs, JSON.stringify(S.link || null), regs].join('|');
    const key = [drawKey, mult, Math.floor(now / 60000), d, at?.i ?? '', landEats()].join('|');
    if (shinyLaterCache.key === key && shinyLaterCache.nodes === adv.nodes) return shinyLaterCache.val;
    if (shinyLaterDraws.key !== drawKey) shinyLaterDraws = { key: drawKey, map: new Map() };
    const ends = DRAW_FAMILIES.map((f) => berryLeft(f, curRegion())).filter((ms) => ms > 0 && ms <= AHEAD).map((ms) => now + ms);
    const drawn = shinyLaterDraws.map, times = [...new Set([...changeTimes(now), ...ends])].sort((a, b) => a - b);
    let seasonEnd = Infinity;
    try { seasonEnd = NS.DAYTIME.seasonUntil(now); } catch {}
    const seasons = new Set((NS.DAYTIME?.SEASONS || []).map((s) => s.key));
    const seasonal = (node) => {
      try {
        const h = NS.HABITATS?.[NS.Adventure.habitatKey(node)];
        return !!h && Object.entries(h).some(([k, tbl]) => seasons.has(k) || Object.keys(tbl || {}).some((id) => NS.FORMS?.seasonOf?.(+id)));
      } catch { return false; }
    };
    const wx = (node) => { try { return NS.WEATHER.current(node) || ''; } catch { return ''; } };
    const tide = (t) => { try { return NS.STORY.lowTide(t) ? 'tide-low' : 'tide-high'; } catch { return ''; } };
    // A step's draw with the berries bm sets, kept by its key (none for this run's step)
    const draw = (node, ch, k, bm) => {
      if (k && drawn.has(k)) return drawn.get(k);
      let r = null;
      try { r = previewWild(node, ch, n, bm); } catch {}
      const out = (r?.entries || []).filter((e) => !veiledOn(node, e.id));
      if (k) drawn.set(k, out);
      return out;
    };
    const roamUntil = new Map();
    for (const r of roamList()) { const ch = r.caught ? null : roamChapter(r.id); if (ch != null) roamUntil.set(ch, r.at.until); }
    // Fresh runs of the chapters steering uses, and this run where n falls on it
    const places = [];
    for (let ch = 0; ch <= (adv.unlocked | 0) && ch < CH.length; ch++) {
      const c = CH[ch], reg = regionOfCh(ch);
      if (!c || c.league || !regionOpen(reg) || roamUntil.has(ch) || !shinyAt(n, reg, mult)) continue;
      const routes = (c.steps || []).filter((s) => s.kind === 'route');
      if (!routes.some((s) => +s.wild > 0)) continue;
      const nodes = routes.map((step, i) => routeNode(ch, { step, i, len: routes.length }));
      places.push({ ch, nodes, tides: routes.some((s) => s.tides || s.tide), seasonal: nodes.map(seasonal) });
    }
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) {
      const node = adv.nodes[at.i];
      places.push({ ch: adv.chapter, nodes: [node], tides: false, seasonal: [!!node?.special || seasonal(node)], stay: at.i, until: roamUntil.get(adv.chapter) ?? Infinity });
    }
    // What a place's draws depend on at time t (now when null): the time of day, the tide where a step waits for one,
    // each step's weather, and the draw berries battle n meets there (bm, bk as text)
    const stateOf = (p, t) => {
      const bm = drawBoosts(n, regionOfCh(p.ch), [], t == null ? 0 : t - now);
      return { ph: phaseAt(t), tide: p.tides ? tide(t ?? now) : '', wx: p.nodes.map(wx), bm, bk: `${bm.rare}:${bm.dex}` };
    };
    const sigOf = (s, past) => [s.ph, s.tide, s.wx.join(','), s.bk, past ? 1 : 0].join('|');
    // A step whose time of day, tide, weather and berries are those now is numbered and drawn as shinyOptions has it: left
    // out
    const runDraws = (p, t, s, past) => {
      const same = (i) => s.ph === p.s0.ph && s.tide === p.s0.tide && s.wx[i] === p.s0.wx[i] && s.bk === p.s0.bk;
      if (p.stay != null) return (past && p.seasonal[0]) || same(0) ? [] : [{ i: 0, entries: draw(p.nodes[0], p.ch, null, s.bm) }];
      const list = freshWilds(p.ch, t), out = [];
      list.forEach((w, k) => {
        if ((k && list[k - 1].step === w.step) || k > d || (past && p.seasonal[w.i]) || same(w.i)) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        out.push({ i: w.i, step: w.step, from: k, to, entries: draw(p.nodes[w.i], p.ch, `${p.ch}|${w.i}|${s.ph}|${s.wx[w.i]}|${s.bk}`, s.bm) });
      });
      return out;
    };
    for (const p of places) { p.s0 = stateOf(p, null); p.sig0 = sigOf(p.s0, false); p.made = new Map(); }
    try {
      times.forEach((t, w) => {
        G.setClock(t);
        for (const p of places) {
          if (t >= (p.until ?? Infinity)) continue;
          const past = t >= seasonEnd && p.seasonal.some(Boolean), s = stateOf(p, t), sig = sigOf(s, past);
          if (sig === p.sig0) continue;
          let m = p.made.get(sig);
          if (!m) p.made.set(sig, m = { s, wins: [], steps: runDraws(p, t, s, past) });
          m.wins.push(w);
        }
      });
    } finally { G.setClock(null); }
    // Each species at each place: the moments that give it, the first with its state there
    const found = new Map();
    for (const p of places) {
      for (const m of p.made.values()) {
        for (const st of m.steps) {
          for (const e of st.entries) {
            const k = `${e.id}|${p.ch}|${p.stay != null ? 'run' : st.i}`;
            let f = found.get(k);
            if (!f) found.set(k, f = { id: e.id, place: p, i: st.i, wins: new Set(), first: Infinity });
            for (const w of m.wins) f.wins.add(w);
            if (m.wins[0] < f.first) Object.assign(f, { first: m.wins[0], s: m.s, p: e.p, step: st.step, from: st.from, to: st.to });
          }
        }
      }
    }
    const keysOf = (f) => {
      const s = f.s, s0 = f.place.s0, out = [];
      if (s.ph !== s0.ph) out.push(NS.DAYTIME.PHASES?.[s.ph]?.key);
      if (s.wx[f.i] !== s0.wx[f.i]) out.push(s.wx[f.i] || 'clear');
      if (s.tide !== s0.tide) out.push(s.tide);
      return out.filter(Boolean);
    };
    const untilOf = (f) => { let w = f.first; while (f.wins.has(w + 1)) w++; return w + 1 < times.length ? times[w + 1] : null; };
    const best = new Map(), odds = new Map(), eat = landEats(), sc = (x) => (x.ok ? 2 : x.berry ? 1 : 0);
    for (const f of found.values()) {
      const ch = f.place.ch, reg = regionOfCh(ch), ok = `${f.id}|${reg}`;
      if (!odds.has(ok)) odds.set(ok, catchOdds(f.id, n, reg, eat));
      const o = { id: f.id, p: f.p, ch, step: f.step, from: f.from, to: f.to, stay: f.place.stay, reach: true, at: times[f.first], until: untilOf(f), keys: keysOf(f), ...odds.get(ok) };
      const b = best.get(f.id);
      if (!b || o.at < b.at || (o.at === b.at && (sc(o) > sc(b) || (sc(o) === sc(b) && o.p > b.p + 1e-9)))) best.set(f.id, { ...o, places: (b?.places || 0) + 1 });
      else b.places++;
    }
    const val = [...best.values()];
    shinyLaterCache = { key, nodes: adv.nodes, val };
    return val;
  }
  // What a battle can be, one row per evolution line: the stage to catch (the earliest, in reach, the one ball holding,
  // the larger share, then the lower stage), with the line's target number, its best guide recommendation, and whether
  // that stage is one the game ranks Rare or above (rare)
  function shinyLines(opts) {
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0), time = (x) => x.at ?? 0;
    const best = new Map(), target = new Map(), rec = new Map();
    for (const o of opts) {
      const base = lineBase(o.id), b = best.get(base);
      if (!b || time(o) < time(b) || (time(o) === time(b) && (score(o) > score(b) || (score(o) === score(b) && (o.p > b.p + 1e-9 || (o.p > b.p - 1e-9 && lineDepth(o.id) < lineDepth(b.id))))))) best.set(base, { ...o, base });
    }
    [...shinyPicks].forEach((id, i) => { const b = lineBase(id); if (!target.has(b)) target.set(b, i); });
    try { for (const r of shinyRecs()) { const b = lineBase(r.target); if (!rec.has(b)) rec.set(b, r); } } catch {}
    return [...best.values()].map((x) => ({ ...x, target: target.has(x.base) ? target.get(x.base) : null, rec: rec.get(x.base) || null, rare: rareTier(x.id) }));
  }
  // The game's own rarity tiers: Rare, Legendary and Unique, those it gives an Ultra or Master Ball
  const rareTier = (id) => { try { return ['rare', 'legendary', 'unique'].includes(NS.Game.tierOf(id)?.key); } catch { return false; } };
  // The rows of what battle n can catch: those worth catching (the pick, the targets in order, the guide's
  // recommendations by rank, then the Rare ones, those whose shiny the save lacks first: a shiny's stats are 10% higher,
  // so one the save holds is worth another; on a tie, those needing no berry, then those caught now before those caught
  // later) or, with all, every line after them; with both counts. With later, the lines battle n gives in reach only at
  // another time of day, weather or tide in the next 24 hours join (ahead), each at its earliest moment. Then those only
  // draw berries in the bag give now (drawWorlds), each with the berries it needs (draws), fewest first. opts holds
  // every option so found.
  function shinyRows(n, mult = 1, all = false, later = false) {
    const id = choiceFor(n), pick = id == null ? null : lineBase(id), opts = [], lines = [], seen = new Set();
    const take = (list) => { for (const x of list) if (!seen.has(x.base)) { seen.add(x.base); lines.push(x); } };
    let ahead = [];
    for (const draws of drawWorlds(n)) {
      const o = shinyOptions(n, mult, draws).map((x) => (draws.length ? { ...x, draws } : x));
      opts.push(...o);
      take(shinyLines(o.filter((x) => x.reach && (x.ok || x.berry))));
      if (later && !draws.length) take(shinyLines(ahead = shinyLater(n, mult).filter((x) => x.ok || x.berry)));
    }
    const worth = lines.filter((x) => x.target != null || x.rec || x.rare || x.base === pick);
    const rows = (all ? lines : worth).sort((a, b) => (b.base === pick) - (a.base === pick)
      || (a.target ?? 1e9) - (b.target ?? 1e9) || (a.rec?.rank ?? 1e9) - (b.rec?.rank ?? 1e9) || b.rare - a.rare
      || shinyOwned(a.id) - shinyOwned(b.id) || (a.draws?.length || 0) - (b.draws?.length || 0) || (a.at ?? 0) - (b.at ?? 0)
      || b.ok - a.ok || b.p - a.p || a.id - b.id);
    return { rows, opts, ahead, worth: worth.length, all: lines.length, pick };
  }
  // Why battle n lands a target nowhere, over the places steering uses: a route gives it, but n is another Pokémon there
  // ('draw') or no shiny in its region ('rate'); every chapter giving it holds a free roamer ('roam'); or no route gives
  // it now ('none')
  function shinyMiss(id, n, mult = 1) {
    const roamAt = new Set(roamList().filter((r) => !r.caught).map((r) => roamChapter(r.id)));
    let why = 'none';
    for (const { key } of NS.STORY.REGIONS || []) {
      if (!key || !regionOpen(key)) continue;
      for (const s of spotIndex(key).get(id) || []) {
        if (!s.on || s.st || s.ph || NS.STORY.CHAPTERS[s.ch]?.league) continue;
        if (roamAt.has(s.ch)) { if (why === 'none') why = 'roam'; }
        else if (!shinyAt(n, key, mult)) why = 'rate';
        else return 'draw';
      }
    }
    return why;
  }

  // ---------- Recommended shinies ----------
  // The PokeCatch Online guide's shiny priority, its "All Endgame" view (EEEEEEEEdison/pokecatch-online-guide: the
  // systems.shiny endgame scores of docs/.vitepress/data/priority-2d.json at bff2cfc, in the order that view ranks
  // them: endgame score, then resource score, then number), as the game's number and endgame score, best first: the
  // SHINY_GUIDE_TOP its page lists.
  const SHINY_GUIDE = '589:100 289:98 530:80 475:80 464:79 248:72 445:69 462:68 609:67 365:66 373:64 409:64 149:62 555:57 130:55 103:54 534:51 45:50 560:50 350:47 214:46 68:43 465:40 59:37 637:32 623:29 376:29 212:29 471:28 620:28 286:28 526:27 625:26 369:26 297:25 448:24 442:23 606:23 389:23 539:22 473:21 76:21 196:20 395:20 521:19 567:19 282:19 476:19 106:19 549:19 579:19 635:19 628:19 181:18 461:17 500:16 260:16 6:16 272:16 556:15 185:15 131:15 598:15 192:14 615:14 584:14 169:14 136:13 423:13 3:12 42301:12 142:12 435:12 254:11 407:11 398:10 614:10 332:10 354:10 470:10 135:10 430:10 359:10 468:9 47903:9 85:9 604:9 553:9 62:8 160:8 80:8 302:8 321:7 230:7 257:7 91:7 157:7 467:6 26:6 279:6';
  const SHINY_GUIDE_TOP = 100, SHINY_REC = 5;   // the guide's longest list; rows a page
  // Species met on a route in an opened region, the only places steering lands a shiny; kept a minute
  let routeWildCache = { key: '', ids: new Set() };
  function routeWild() {
    const key = `${trainerKey()}|${Math.floor(Date.now() / 60000)}`;
    if (routeWildCache.key === key) return routeWildCache.ids;
    const ids = new Set();
    for (const { key: reg } of NS.STORY.REGIONS || []) {
      if (!reg || !regionOpen(reg)) continue;
      for (const [id, spots] of spotIndex(reg)) if (spots.some((s) => !s.st && !s.ph && !NS.STORY.CHAPTERS[s.ch]?.league)) ids.add(id);
    }
    routeWildCache = { key, ids };
    return ids;
  }
  // The form to catch for a species' shiny: of the species and the lower forms that evolve into it, the one met on a
  // route whose single ball lands most often, the lower form on a tie. The battle number fixes the ball, while each
  // retry draws the stage again, and a wild line shows its stages 70:25:5. null when no route gives any.
  function shinyForm(id, wild = routeWild()) {
    let best = wild.has(id) ? { id, steps: [], p: catchChance(id, 1) } : null;
    const steps = [];
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) {
      steps.unshift(link);
      const p = wild.has(link.from) ? catchChance(link.from, 1) : -1;
      if (p >= 0 && p > (best ? best.p : -1) - 1e-12) best = { id: link.from, steps: [...steps], p };
    }
    return best;
  }
  const shinyFormId = (id) => shinyForm(id)?.id ?? id;
  // A target no route gives, kept from before targets took their best form, becomes the lower form a route gives
  function normShinyPicks() {
    const wild = routeWild();
    let moved = false;
    for (const id of [...shinyPicks]) {
      const form = wild.has(id) ? null : shinyForm(id, wild);
      if (form) { shinyPicks.delete(id); shinyPicks.add(form.id); moved = true; }
    }
    if (moved) store.set('shinyPicks', [...shinyPicks]);
  }
  // A shiny of the species, or of a lower form that evolves into it, held now (the game's Pokédex: caught, not lost)
  function shinyHeld(id) {
    if (shinyOwned(id)) return true;
    for (let link = evoLink(id), n = 0; link && n < 4; link = evoLink(link.from), n++) if (shinyOwned(link.from)) return true;
    return false;
  }
  // The guide's first SHINY_GUIDE_TOP that a route gives, directly or as a lower form, in its order, without those whose
  // shiny the save holds, directly or as a lower form. The route part is kept a minute; a shiny caught drops out at once.
  let shinyRecCache = { key: '', list: [] };
  function shinyRecs() {
    const wild = routeWild();
    if (shinyRecCache.key !== routeWildCache.key) {
      const list = [];
      for (const [i, entry] of SHINY_GUIDE.split(' ').slice(0, SHINY_GUIDE_TOP).entries()) {
        const [id, score] = entry.split(':').map(Number), form = shinyForm(id, wild);
        if (form) list.push({ rank: i + 1, target: id, score, ...form });
      }
      shinyRecCache = { key: routeWildCache.key, list };
    }
    return shinyRecCache.list.filter((r) => !shinyHeld(r.target));
  }

  // ---------- Game Corner slots (game v0.5.22) ----------
  // A spin's three stops come from fixedRoll('slot', `${bet}x${tier}:${count}`, reel): one count per bet multiplier,
  // shared by every Game Corner and moved on only by a spin at that bet. The game always plays tier 3, all five lines:
  // its tier starts at 3 and the only call that sets it passes the current one. A reel shows its stop and the two
  // symbols below it. A spin costs the casino's bet times the multiplier. Read only: nothing here spins or touches a
  // count.
  const SLOT_REELS = [
    'seven berry psy koki pika bar magneti berry psy koki seven pika magneti berry koki psy bar pika magneti berry',
    'bar psy seven koki berry magneti pika koki psy bar berry magneti seven pika koki psy berry magneti pika koki',
    'koki seven psy berry magneti pika bar koki psy berry magneti psy pika koki bar berry magneti psy pika koki',
  ].map((s) => s.split(' '));
  const SLOT_LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];   // the row each reel shows on a line
  const SLOT_MULTS = [1, 5, 10, 50, 100, 250];
  const SLOT_SCAN = 10000;
  const slotKey = (mult) => `${mult}x3`;
  const slotCount = (key) => { try { return Math.max(0, Math.floor(+NS.Game.S.casino?.n?.sq?.[key] || 0)); } catch { return 0; } };
  // The bet of the Game Corner where the shop is, as the game takes it
  function slotBet() {
    try {
      const reg = NS.Game.shopRegion().key, list = NS.CONFIG.CASINOS || [];
      return +(list.find((c) => c.regions?.includes(reg)) || list[0])?.bet || 2500;
    } catch { return 2500; }
  }
  // The coins a line pays at ×1: three of a kind, else two berries or two Shellder starting it
  const SLOT_PAY = { seven: 220, bar: 66, pika: 15, magneti: 12, psy: 10, koki: 8, berry: 6 }, SLOT_PAIR = { berry: 2, koki: 1 };
  // The game's own symbols for the small wins: a Pokémon's sprite, or the Razz Berry
  const SLOT_ICON = { pika: 25, magneti: 81, psy: 54, koki: 90, berry: 'razz-berry' };
  // Spin i of a sequence (0 = its first ever): whether any of the five lines shows 777 or BAR, the best-paying other
  // kind any shows three of (kind), and the coins the spin pays at ×1; the game pays that times the multiplier
  function slotSpin(key, i) {
    const len = SLOT_REELS[0].length;
    const stops = SLOT_REELS.map((_, r) => Math.min(len - 1, Math.floor(NS.Game.fixedRoll('slot', `${key}:${i}`, r) * len)));
    let seven = false, bar = false, kind = null, pay = 0;
    for (const rows of SLOT_LINES) {
      const [a, b, c] = rows.map((row, r) => SLOT_REELS[r][(stops[r] + row) % len]);
      if (a === b && b === c) {
        seven ||= a === 'seven'; bar ||= a === 'bar'; pay += SLOT_PAY[a] || 0;
        if (a !== 'seven' && a !== 'bar' && !(SLOT_PAY[kind] >= SLOT_PAY[a])) kind = a;
      } else if (a === b) pay += SLOT_PAIR[a] || 0;
    }
    return { seven, bar, kind, pay };
  }
  // A sequence from its next spin: the spins to its next 777 and BAR, and to its next small win, three of another kind
  // on a line without either, with that kind and all the spin pays at ×1 (1 = the next spin). Kept until the trainer or
  // the count changes.
  const slotScans = new Map();
  function slotForecast(key) {
    const who = trainerKey(), from = slotCount(key), known = slotScans.get(key);
    if (known && known.who === who && known.from === from) return known;
    const out = { who, from, key, seven: null, bar: null, small: null };
    for (let k = 0; k < SLOT_SCAN && !(out.seven && out.bar && out.small); k++) {
      const s = slotSpin(key, from + k);
      if (s.seven && !out.seven) out.seven = { at: k + 1 };
      if (s.bar && !out.bar) out.bar = { at: k + 1 };
      if (s.kind && !s.seven && !s.bar && !out.small) out.small = { at: k + 1, pay: s.pay, kind: s.kind };
    }
    slotScans.set(key, out);
    return out;
  }

  // ---------- Game Corner pachinko (game v0.5.22) ----------
  // The hole in the middle sometimes keeps a ball and gives an item: fixedRoll('mys', balls it kept so far) on the game's
  // weighted table; a stone takes fixedRoll('mys', n, 1) among the shop's stones, and an EXP candy steps down to the
  // largest one the shop sells. Every kept ball counts, however it got there. Which ball the hole keeps is the physics
  // (Math.random): only balls a reload interrupted are settled by their shot number, so shots are not forecast.
  const PACHI_BOX = [
    [['exp-candy-s', 19], ['berry-oran', 17], ['berry-pecha', 9], ['razz-berry', 8.5]],
    [['exp-candy-m', 10], ['pinap-berry', 5], ['lansat-berry', 5], ['berry-sitrus', 5]],
    [['stone', 4], ['golden-razz-berry', 3], ['nanab-berry', 3], ['enigma-berry', 3], ['rowap-berry', 3]],
    [['rare-candy', 1], ['exp-candy-xl', 0.5], ['starf-berry', 1.5], ['belue-berry', 2.5]],
  ];
  const PACHI_TOP = new Set(PACHI_BOX[3].map(([k]) => k));
  const PACHI_AHEAD = 30, PACHI_SCAN = 400, PACHI_LIST = 8;
  function pachiCounts() {
    try {
      const c = NS.Game.S.casino || {};
      return { shots: Math.max(0, Math.floor(+c.shotN || 0)), boxes: Math.max(0, Math.floor(+c.n?.mys || 0)) };
    } catch { return { shots: 0, boxes: 0 }; }
  }
  // The table entry a roll in [0, 1) lands on, walked as the game walks it
  function pachiPick(u) {
    let z = u * 100;
    for (const tier of PACHI_BOX) for (const [k, w] of tier) if ((z -= w) < 0) return k;
    return 'exp-candy-s';
  }
  // The items the next kept balls give (at 1 = the next one) and the valuable ones among the next PACHI_SCAN.
  // Kept until the trainer, the count, the shop's stones or its candies change.
  let pachiScan = null;
  function pachiForecast() {
    const { shots, boxes } = pachiCounts();
    let stones = [];
    try { stones = (NS.Game.shopStones() || []).filter((id) => typeof id === 'string'); } catch {}
    const candies = Object.keys(NS.CONFIG?.EXP_CANDIES || {});
    const candy = (k) => {
      let c = candies.indexOf(k);
      if (c < 0) return k;
      try { while (c > 0 && !NS.Game.shopUnlocked({ id: candies[c] })) c--; } catch {}
      return candies[c];
    };
    const sig = `${trainerKey()}|${boxes}|${stones.join()}|${candies.map(candy).join()}`;
    if (pachiScan?.sig !== sig) {
      const next = [], top = [];
      for (let i = 0; i < PACHI_SCAN && (i < PACHI_AHEAD || top.length < PACHI_LIST); i++) {
        const n = boxes + i, k = pachiPick(NS.Game.fixedRoll('mys', n));
        const id = k === 'stone' ? stones[Math.floor(NS.Game.fixedRoll('mys', n, 1) * stones.length)] ?? null : candy(k);
        const box = { at: i + 1, id, stone: k === 'stone', top: PACHI_TOP.has(id) };
        if (i < PACHI_AHEAD) next.push(box);
        if (box.top && top.length < PACHI_LIST) top.push(box);
      }
      pachiScan = { sig, boxes, next, top };
    }
    return { ...pachiScan, shots };
  }

  // ---------- Drop stats (game v0.5.22) ----------
  // What the game's own counters gained since this chapter started here, or since a reset: battles, catches, eggs
  // hatched, prize money (Game.earn), coins, and every item into the bag, bought ones too. EXP has no counter: each
  // team member's level and progress is read every tick, with xpForNext for the levels in between, so EXP lost at the
  // level cap does not count. Kept in cc-drops: a reload carries on for the same trainer and chapter.
  const DROP_COUNTS = ['battles', 'caught', 'hatched', 'earned', 'coinIn'];
  const dropsState = (v) => (v && typeof v === 'object' && typeof v.who === 'string' && Number.isFinite(v.at) && Number.isFinite(v.xp)
    && v.base && typeof v.base === 'object' && v.team && typeof v.team === 'object' ? v : null);
  let drops = dropsState(store.get('drops', null));
  function dropCounts() {
    const st = NS.Game.S.stats || {}, out = { items: {} };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, Math.floor(+st[k] || 0));
    for (const [id, n] of Object.entries(st.itemIn && typeof st.itemIn === 'object' ? st.itemIn : {})) if (+n > 0) out.items[id] = Math.floor(+n);
    return out;
  }
  // The EXP one Pokémon took in between two readings: the rest of its old level, the levels between, its new progress
  function xpBetween([lv, xp], m) {
    if (!(m.level > lv || (m.level === lv && m.xp > xp))) return 0;
    let sum = m.xp - xp;
    for (let l = lv; l < m.level; l++) sum += Math.max(0, +NS.Game.xpForNext?.(l, m) || 0);
    return Math.max(0, sum);
  }
  function trackDrops() {
    const adv = ADV(), S = NS.Game.S, who = trainerKey(), before = JSON.stringify(drops);
    if (!drops || drops.who !== who || (!special(adv) && drops.ch !== adv.chapter)) {
      // A fresh start waits until the game has played any time away, which belongs to before it
      const CU = NS.CatchUp, last = +S.lastTick;
      if (CU?.held || CU?.pending || CU?.busy || (last > 0 && NS.Game.time() - last > 60000)) {
        drops = null;
        if (before !== 'null') store.del('drops');
        return;
      }
      drops = { who, ch: special(adv) ? null : adv.chapter, at: Date.now(), base: dropCounts(), xp: 0, team: {} };
    }
    // A counter the game started over counts again from nought
    const now = dropCounts(), base = drops.base;
    for (const k of DROP_COUNTS) if (!Number.isFinite(base[k])) base[k] = now[k]; else if (now[k] < base[k]) base[k] = 0;
    if (!base.items || typeof base.items !== 'object') base.items = { ...now.items };
    for (const [id, n] of Object.entries(base.items)) if (!((now.items[id] || 0) >= n)) base.items[id] = 0;
    // A member that joins the team counts from its first reading
    const mons = new Map((S.mons || []).map((m) => [m.uid, m])), team = {};
    for (const uid of Array.isArray(S.team) ? S.team : []) {
      const m = mons.get(uid);
      if (!m || !Number.isFinite(m.level) || !Number.isFinite(m.xp)) continue;
      const was = drops.team[uid];
      if (Array.isArray(was) && Number.isFinite(was[0]) && Number.isFinite(was[1])) drops.xp += xpBetween(was, m);
      team[uid] = [m.level, m.xp];
    }
    drops.team = team;
    if (JSON.stringify(drops) !== before) store.set('drops', drops);
  }
  // What came in so far: the counts, the items by how many came in, and the shinies caught or hatched since the start
  function dropGains() {
    if (!drops) return null;
    const now = dropCounts(), base = drops.base, out = { ms: Math.max(0, Date.now() - drops.at), xp: Math.round(drops.xp) };
    for (const k of DROP_COUNTS) out[k] = Math.max(0, now[k] - (base[k] || 0));
    out.items = Object.entries(now.items).map(([id, n]) => [id, n - (+base.items?.[id] || 0)]).filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    out.shiny = (NS.Game.S.mons || []).filter((m) => m.shiny && +m.caughtAt >= drops.at).length;
    return out;
  }
  const resetDrops = () => { drops = null; trackDrops(); };

  // ---------- Eggs (game v0.5.22) ----------
  // Read-only daycare forecast (was Egg Stargazing). Egg #k is shiny when fixedRoll('egg', k) < rate;
  // fixedRoll('egg', k, 1) picks the laying parent. Tables are the game's PENSION config.
  const EGG_DITTO = 132;
  const EGG_BASE = 1 / 512;     // base shiny rate
  const EGG_PARENT = 1 / 16;    // the laying parent is shiny (including a second Ditto)
  const EGG_PARENT_OLD = 0.1;   // eggs laid by older game versions
  const EGG_BERRY = 2;          // Ditto ate a Belue Berry: rate x2
  const EGG_NO_EGG = new Set([137, 233, 474, 442, 479, 47901, 47902, 47903, 47904, 47905, 556]);
  // v0.5.22 QUEST_EGG exceptions, keyed by the HABITATS quest recorded in adv.gifts.
  const EGG_QUEST_EGG = { 442: 'spiritomb', 479: 'rotom-tv', 47901: 'rotom-heat', 47902: 'rotom-wash', 47903: 'rotom-frost', 47904: 'rotom-fan', 47905: 'rotom-mow' };
  const EGG_LAYS = { 490: 489, 489: 489 };
  const EGG_FORM_EGG = { 41201: 41201, 41202: 41202, 41301: 41201, 41302: 41202, 47901: 47901, 47902: 47902, 47903: 47903, 47904: 47904, 47905: 47905, 58501: 58501, 58502: 58502, 58503: 58503, 58601: 58501, 58602: 58502, 58603: 58503 };
  const EGG_REGIONS = { kanto: [1, 151], johto: [152, 251], hoenn: [252, 386], sinnoh: [387, 493], unova: [494, 649] };
  const eggRange = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const EGG_LEGEND = new Set([...eggRange(144, 146), 150, 151, ...eggRange(243, 245), ...eggRange(249, 251), ...eggRange(377, 386), ...eggRange(480, 494), ...eggRange(638, 649)]);
  // Pre-evolution map (child:parent, from the game's EVOLUTIONS), used to work out what hatches
  const EGG_FROM = Object.fromEntries('2:1,3:2,5:4,6:5,8:7,9:8,11:10,12:11,14:13,15:14,17:16,18:17,20:19,22:21,24:23,25:172,26:25,28:27,30:29,31:30,33:32,34:33,35:173,36:35,38:37,39:174,40:39,42:41,44:43,45:44,47:46,49:48,51:50,53:52,55:54,57:56,59:58,61:60,62:61,64:63,65:64,67:66,68:67,70:69,71:70,73:72,75:74,76:75,78:77,80:79,82:81,85:84,87:86,89:88,91:90,93:92,94:93,97:96,99:98,101:100,103:102,105:104,106:236,107:236,110:109,112:111,113:440,117:116,119:118,121:120,122:439,124:238,125:239,126:240,130:129,134:133,135:133,136:133,139:138,141:140,143:446,148:147,149:148,153:152,154:153,156:155,157:156,159:158,160:159,162:161,164:163,166:165,168:167,169:42,171:170,176:175,178:177,180:179,181:180,182:44,183:298,184:183,185:438,186:61,188:187,189:188,192:191,195:194,196:133,197:133,199:79,202:360,205:204,208:95,210:209,212:123,217:216,219:218,221:220,224:223,226:458,229:228,230:117,232:231,233:137,237:236,242:113,247:246,248:247,253:252,254:253,256:255,257:256,259:258,260:259,262:261,264:263,266:265,267:266,268:265,269:268,271:270,272:271,274:273,275:274,277:276,279:278,281:280,282:281,284:283,286:285,288:287,289:288,291:290,292:290,294:293,295:294,297:296,301:300,305:304,306:305,308:307,310:309,315:406,317:316,319:318,321:320,323:322,326:325,329:328,330:329,332:331,334:333,340:339,342:341,344:343,346:345,348:347,350:349,354:353,356:355,358:433,362:361,364:363,365:364,367:366,368:366,372:371,373:372,375:374,376:375,388:387,389:388,391:390,392:391,394:393,395:394,397:396,398:397,400:399,402:401,404:403,405:404,407:315,409:408,411:410,413:412,414:412,416:415,419:418,421:420,423:422,424:190,426:425,428:427,429:200,430:198,432:431,435:434,437:436,444:443,445:444,448:447,450:449,452:451,454:453,457:456,460:459,461:215,462:82,463:108,464:112,465:114,466:125,467:126,468:176,469:193,470:133,471:133,472:207,473:221,475:281,476:299,477:356,478:361,496:495,497:496,499:498,500:499,502:501,503:502,505:504,507:506,508:507,510:509,512:511,514:513,516:515,518:517,520:519,521:520,523:522,525:524,526:525,528:527,530:529,533:532,534:533,536:535,537:536,541:540,542:541,544:543,545:544,547:546,549:548,552:551,553:552,555:554,558:557,560:559,563:562,565:564,567:566,569:568,571:570,573:572,575:574,576:575,578:577,579:578,581:580,583:582,584:583,586:585,589:588,591:590,593:592,596:595,598:597,600:599,601:600,603:602,604:603,606:605,608:607,609:608,611:610,612:611,614:613,617:616,620:619,623:622,625:624,628:627,630:629,634:633,635:634,637:636'
    .split(',').map((p) => p.split(':').map(Number)));
  const EGG_GRID = 20;
  // Save fields are untrusted (imports, other tools): ids and egg numbers end up in markup and loops
  const eggArr = (v) => (Array.isArray(v) ? v : []);
  const eggIsId = (v) => Number.isInteger(v) && v > 0;
  const eggCount = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

  // Egg #k: parent = parents[floor(fixedRoll('egg', k, 1) * parents.length)], shiny when fixedRoll('egg', k) < rate
  const eggRoot = (id) => { let k = baseId(id); while (EGG_FROM[k]) k = EGG_FROM[k]; return k; };
  function eggCanLay(m, breeder, gifts) {
    if (m === breeder || m.noEgg) return false;
    const blocked = EGG_NO_EGG.has(m.id) || EGG_NO_EGG.has(eggRoot(m.id));
    // Quest eligibility uses the base-form root, independently of FORM_EGG's laid species.
    // A Rotom appliance needs both its own quest and the base Rotom quest, not just ownership.
    const questReady = EGG_QUEST_EGG[m.id] && gifts?.[EGG_QUEST_EGG[m.id]] && gifts?.[EGG_QUEST_EGG[baseId(m.id)]];
    return (!blocked || !!questReady) && (!EGG_LEGEND.has(eggRoot(m.id)) || EGG_LAYS[m.id] != null);
  }

  // Since v0.5.192 a game linked to an account asks the server for the shiny result of a numbered egg.
  // These are the game's own account keys; only their existence is checked.
  const EGG_CLOUD_KEYS = ['pokecatch-cloud-user', 'sb-qglircqqrtgdvxawisoz-auth-token'];
  const eggLinked = () => EGG_CLOUD_KEYS.some((k) => { try { return !!localStorage.getItem(k); } catch { return false; } });

  function eggRead() {
    let s;
    try { s = NS?.Game?.S; } catch { return null; }
    if (!s || typeof s !== 'object') return null;
    const p = s.pension && typeof s.pension === 'object' ? s.pension : {};
    const laid = eggArr(p.eggs);
    const eggs = laid.filter((e) => e && typeof e === 'object' && eggIsId(e.id));
    const me = `${s.trainer?.since ?? ''}:${s.trainer?.id ?? ''}`;
    const ranges = ['kanto', ...eggArr(s.travel?.to), s.link?.to].filter((k) => typeof k === 'string' && Object.hasOwn(EGG_REGIONS, k)).map((k) => EGG_REGIONS[k]);
    const mons = eggArr(p.mons).map((x) => x && x.mon).filter((m) => m && typeof m === 'object' && eggIsId(m.id));
    // v0.5.20 reserves only the first Ditto in saved daycare order for breeding.
    const breeder = mons.find((m) => m.id === EGG_DITTO);
    return {
      save: s,
      me,
      server: eggLinked(),
      eggs,
      roll: (k, slot = 0) => NS.Game.fixedRoll('egg', k, slot),
      next: eggCount(p.laid) ?? eggCount((+s.stats?.hatched || 0) + laid.length) ?? 0,
      parents: mons.filter((m) => eggCanLay(m, breeder, s.adv?.gifts)),
      charges: +p.bx || 0,
      isOpen: (id) => { const n = baseId(id); return ranges.some(([a, b]) => n >= a && n <= b); },
    };
  }

  const eggParentAt = (st, k) => (st.parents.length ? st.parents[Math.floor(st.roll(k, 1) * st.parents.length)] : null);
  function eggSpeciesOf(st, pid) {
    if (EGG_LAYS[pid] != null) return EGG_LAYS[pid];
    if (EGG_FORM_EGG[pid] != null) return EGG_FORM_EGG[pid];
    let k = baseId(pid);
    while (EGG_FROM[k] && st.isOpen(EGG_FROM[k])) k = EGG_FROM[k];
    return k;
  }
  function eggWillBeShiny(st, k) {
    const p = eggParentAt(st, k);
    if (!p) return false;
    return st.roll(k) < (p.shiny ? EGG_PARENT : EGG_BASE) * (k - st.next < st.charges ? EGG_BERRY : 1);
  }
  const eggRateOf = (sp, bx) => Math.max(sp ? (+sp === 2 ? EGG_PARENT : EGG_PARENT_OLD) : 0, EGG_BASE) * (bx ? EGG_BERRY : 1);
  // The local formula for an egg already laid (the game's own fallback when it does not ask the server).
  // An egg without a number (laid before numbered eggs) rolls on a hash the game does not expose: unknown.
  const eggFormulaShiny = (st, e) => (Number.isInteger(e.k) ? st.roll(e.k) < eggRateOf(e.sp, e.bx) : null);
  // Settled result: the server's answer (so), a fixed result, or the formula when the game rolls locally.
  // null while a linked game still has to ask the server.
  function eggResult(st, e) {
    if (Number.isInteger(e.so)) return e.so === 1;
    if ('shiny' in e) return !!e.shiny;
    if (st.server && Number.isInteger(e.k)) return null;
    return eggFormulaShiny(st, e);
  }
  // Counts steps instead of comparing k with from + limit, so even a huge egg number terminates
  function eggFindNext(st, test, n = 1, from = st.next, limit = 30000) {
    const out = [];
    for (let i = 0; out.length < n && i < limit; i++) if (test(from + i)) out.push(from + i);
    return out;
  }

  // Server check: a hatched Pokémon keeps its egg's number and inputs (ek, esp, ebx); es exists only when the
  // server decided its shiny result. Samples live under Egg Stargazing's key, because the Pokémon may later be
  // released or traded away. Duplicates the game turns into candy are never seen.
  const EGG_CHECK_KEY = 'eggq-check', EGG_CHECK_MAX = 5000;
  let eggCheckLog = null;
  window.addEventListener?.('storage', (e) => { if (e.key === EGG_CHECK_KEY || e.key === null) eggCheckLog = null; });
  const eggValidRow = (r) => !!r && typeof r === 'object' && Number.isInteger(r.k) && Number.isFinite(r.at);
  function eggLoadCheck() {
    if (eggCheckLog) return eggCheckLog;
    try { eggCheckLog = JSON.parse(localStorage.getItem(EGG_CHECK_KEY) || 'null'); } catch {}
    if (!eggCheckLog || eggCheckLog.v !== 1 || typeof eggCheckLog.by !== 'object' || !eggCheckLog.by) eggCheckLog = { v: 1, by: {} };
    // Drop anything another script could have written malformed
    for (const [who, rows] of Object.entries(eggCheckLog.by)) {
      if (!rows || typeof rows !== 'object') { delete eggCheckLog.by[who]; continue; }
      for (const [uid, r] of Object.entries(rows)) if (!eggValidRow(r)) delete rows[uid];
    }
    return eggCheckLog;
  }
  // Own Pokémon only: ones received from other players are rebuilt by the game without egg fields
  const eggHatchedMons = (s) => [...new Map([...eggArr(s.mons), ...eggArr(s.pension?.mons).map((x) => x && x.mon),
    ...eggArr(s.under?.slots).flatMap((x) => eggArr(x && x.mons)), s.tradeOut?.mon, ...eggArr(s.mktOut).map((x) => x && x.mon)]
    .filter((m) => m && typeof m === 'object' && Number.isInteger(m.ek) && !m.ot).map((m) => [m.uid ?? m, m])).values()];
  // Logs this trainer's new hatches the server decided, and returns how many of all its logged ones the formula got wrong
  function eggCheckSamples(st) {
    const log = eggLoadCheck();
    const mine = log.by[st.me] || (log.by[st.me] = {});
    let added = 0;
    for (const m of eggHatchedMons(st.save)) {
      if (!Number.isInteger(m.es) || typeof m.uid !== 'string' || mine[m.uid]) continue;
      const pred = st.roll(m.ek) < eggRateOf(m.esp, m.ebx);
      mine[m.uid] = { k: m.ek, id: m.id, g: m.es, p: pred ? 1 : 0, s: m.shiny ? 1 : 0, at: Date.now() };
      added++;
    }
    if (added) {
      // One cap for the whole log, which shares the game's storage quota: other trainers go first,
      // then the oldest matching samples; mismatches go last
      const rows = Object.entries(log.by).flatMap(([who, r]) => Object.entries(r).map(([uid, e]) => [who, uid, e]));
      if (rows.length > EGG_CHECK_MAX) {
        rows.sort(([wa, , a], [wb, , b]) => (wa === st.me) - (wb === st.me) || (a.p !== a.s) - (b.p !== b.s) || a.at - b.at)
          .slice(0, rows.length - EGG_CHECK_MAX).forEach(([who, uid]) => delete log.by[who][uid]);
        for (const who of Object.keys(log.by)) if (!Object.keys(log.by[who]).length) delete log.by[who];
      }
      try { localStorage.setItem(EGG_CHECK_KEY, JSON.stringify(log)); } catch {}
    }
    return Object.values(mine).filter((r) => r.p !== r.s).length;
  }

  // Plain data for the Eggs tab; null without a save. Shiny fields: true/false, or null when unknown
  // (a linked egg the server has not settled, or predictions off because the server disagreed).
  function eggView() {
    const st = eggRead();
    if (!st) return null;
    const predOff = st.server && eggCheckSamples(st) > 0;
    const now = gameNow();
    const view = {
      linked: st.server, predOff, next: st.next, charges: eggCount(st.charges) ?? 0,
      hatched: eggCount(+st.save.stats?.hatched), noParent: !st.parents.length,
      incubator: st.eggs.map((e) => {
        const hatchAt = +e.hatchAt || 0, span = hatchAt - (+e.laidAt || 0), left = Math.max(0, hatchAt - now);
        const shiny = eggResult(st, e);
        return {
          k: Number.isInteger(e.k) ? e.k : null, id: e.id, left, ready: left <= 0,
          pct: span > 0 ? Math.max(0, Math.min(100, Math.round((1 - left / span) * 100))) : 100,
          shiny, guess: shiny === null && !predOff ? eggFormulaShiny(st, e) : null,
        };
      }),
      nextEgg: null, nextShiny: null, upcoming: [],
    };
    const p0 = eggParentAt(st, st.next);
    if (!p0) return view;
    const egg = (k, p) => ({ k, parent: p.id, parentShiny: !!p.shiny, species: eggSpeciesOf(st, p.id) });
    view.nextEgg = { ...egg(st.next, p0), shiny: predOff ? null : eggWillBeShiny(st, st.next) };
    for (let i = 0; i < EGG_GRID; i++) {
      const k = st.next + i;
      view.upcoming.push({ ...egg(k, eggParentAt(st, k)), shiny: predOff ? null : eggWillBeShiny(st, k) });
    }
    // false: no shiny within the search bound
    if (!predOff) {
      const ks = eggFindNext(st, (k) => eggWillBeShiny(st, k), 1, st.next + 1)[0];
      view.nextShiny = ks === undefined ? false : { ...egg(ks, eggParentAt(st, ks)), toGo: ks - st.next + 1 };
    }
    return view;
  }

  // ---------- Underground (game v0.5.22) ----------
  // An expedition is settled when it leaves: Underground.send plays simulate(team, tunnel, start, n) on the expedition
  // number n (S.under.n), keeps the result and moves n on by one. Every floor's loot comes from fixedRoll('under', 'n:floor')
  // whatever the team, so what each coming number brings is known at any depth (ugLoot follows the game roll for roll);
  // the team only decides how deep it gets. That takes the game's own simulate, which plays in the game's sandbox, where
  // nothing is saved, and runs here only when asked. A bay's next tunnel is drawn by chance (Math.random) when its
  // expedition leaves, so one tunnel per bay is known ahead.
  const UGC = () => NS.CONFIG?.UNDERGROUND;
  const UG_GEODES = ['common', 'uncommon', 'rare', 'legendary'];
  const UG_FOSSIL_ITEM = { 138: 'helix-fossil', 140: 'dome-fossil', 142: 'old-amber', 345: 'root-fossil', 347: 'claw-fossil', 408: 'skull-fossil', 410: 'armor-fossil', 564: 'cover-fossil', 566: 'plume-fossil' };
  const UG_SCAN = 400;   // floors the forecast reads ahead
  const ugOpen = () => { try { return (ADV()?.badges || []).includes(UGC().OPEN_BADGE); } catch { return false; } };
  const ugBand = (floor) => { let band = 0; UGC().LOOT.BANDS.forEach((from, i) => { if (floor >= from) band = i; }); return band; };
  // S.under as the game reads it today: on a new day (midnight in Paris) the count and who went start over, which the
  // game writes only on its next look
  function ugState() {
    const C = UGC(), G = NS.Game, U = G?.S?.under;
    if (!C || !U || typeof U !== 'object' || Array.isArray(U)) return null;
    let day;
    try { day = NS.Underground.dayKey(G.time()); } catch { return null; }
    const fresh = U.day !== day, extra = Math.min(Math.max(0, Math.floor(+U.extra || 0)), C.SLOT_BUY.length);
    const slots = Array.isArray(U.slots) ? U.slots.filter((s) => s && typeof s === 'object') : [];
    const perDay = C.PER_BOUGHT.reduce((sum, x, i) => sum + (i < extra ? x : 0), C.PER_DAY), sent = fresh ? 0 : Math.max(0, +U.sent || 0);
    return {
      C, U, day, slots, perDay, sent, left: Math.max(0, perDay - sent), used: fresh ? {} : U.used || {},
      n: Number.isInteger(U.n) && U.n >= 0 ? U.n : 0, best: +U.best || 0, miles: U.miles || {},
      bayCount: Math.max(C.SLOTS + extra, slots.length, ...slots.map((s) => (Number.isInteger(s.bay) ? s.bay : -1) + 1)),
    };
  }
  const ugStarts = (st) => [1, ...(st.C.START_FLOORS || []).filter((f) => st.best >= f)];
  const ugTheme = (key) => UGC().THEMES.find((x) => x.key === key) || null;
  // Each bay with its expedition and the tunnel its next one gets when that is known: the game draws again a free bay's
  // tunnel that a busy bay, or a free one before it, already shows
  function ugBays(st) {
    const next = st.U.next || {}, at = (b) => st.slots.find((s) => s.bay === b) || null, shown = (b) => at(b)?.theme || next[b] || null;
    const all = Array.from({ length: st.bayCount }, (_, b) => b);
    return all.map((b) => {
      const slot = at(b), key = ugTheme(next[b]) ? next[b] : null;
      const redraw = !slot && key != null && all.some((m) => m !== b && shown(m) === key && (at(m) || m < b));
      let prog = null;
      if (slot?.res) { try { prog = NS.Underground.progress(slot); } catch {} }
      return { bay: b, slot, prog, next: redraw ? null : key };
    });
  }
  // Underground.send's loot, roll for roll: what the game can give (items of opened regions, fossils, plates while Arceus
  // is out), each floor's fight money and two wall rolls, every 10th floor the guard's shards and two rolls, and a start
  // floor's bonus doubling rolls by chance. The tunnel only picks which plate.
  function ugLoot(n, start, upto, themeKey) {
    const G = NS.Game, C = UGC(), L = C.LOOT, S = G.S, U = S.under || {};
    const regionOk = (reg) => { try { return !!NS.STORY.regionUnlocked(reg, S.adv); } catch { return false; } };
    const itemOk = (id) => {
      if (id.endsWith('-stone') && !/^(fire|water|thunder|leaf|moon)-/.test(id)) return regionOk(id === 'sun-stone' ? 'johto' : 'sinnoh');
      const evos = Object.values(NS.EVOLUTIONS || {}).flatMap((list) => list.filter((e) => e.item === id));
      return !evos.length || evos.some((e) => regionOk(G.regionOfDex(e.to)));
    };
    const fam = (id) => G.famIds(id).some((m) => S.dex?.[m]);
    const fossils = Object.entries(L.FOSSILS).filter(([reg]) => regionOk(reg))
      .flatMap(([reg, list]) => list.filter(([id]) => !L.FOSSIL_AFTER?.includes(reg) || fam(id)).map(([id, lv]) => ({ id, lv, reg })));
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    const items = L.ITEMS.map((x) => ({ ...x, of: x.kind === 'item' ? (x.of || [x.id]).filter(itemOk) : x.kind === 'fossil' ? fossils : null }))
      .filter((x) => (!x.of || x.of.length) && (x.kind !== 'plate' || arceus));
    const pending = new Set((Array.isArray(U.slots) ? U.slots : []).flatMap((s) => (s?.res?.loot || []).flat()).filter((x) => x?.k === 'plate').map((x) => x.type));
    const plates = Object.keys(L.PLATES).filter((p) => !U.plates?.[p] && !G.owns(NS.FORMS?.plateForm(p)) && !pending.has(p));
    const types = ugTheme(themeKey)?.types || [], bonus = +C.START_BONUS?.[start] || 1, out = [];
    let roll = Math.random;
    const pick = (list, w) => { let r = roll() * list.reduce((s, x) => s + w(x), 0); for (const x of list) if ((r -= w(x)) < 0) return x; return list[list.length - 1]; };
    const one = (list) => list[Math.floor(roll() * list.length)];
    const pay = (x) => { const v = x * bonus; return Math.floor(v) + (roll() < v % 1 ? 1 : 0); };
    const draw = (band, guard) => {
      const pool = items.filter((x) => x.w[band] > 0 && (!guard || x.guard));
      if (!pool.length) return null;
      const got = pick(pool, (x) => x.w[band]), mult = guard ? L.GUARD_MULT : 1;
      switch (got.kind) {
        case 'money': return { k: 'money', n: L.MONEY[band] * mult };
        case 'shards': return { k: 'shards', n: L.SHARDS[band] * mult };
        case 'item': return { k: 'item', id: one(got.of) };
        case 'geode': return { k: 'geode', t: got.tier };
        case 'fossil': { const f = one(got.of); return { k: 'fossil', id: f.id, lv: f.lv, reg: f.reg }; }
        case 'plate': {
          if (!plates.length) return null;
          const p = pick(plates, (x) => (types.includes(x) ? L.PLATE_THEME : 1));
          plates.splice(plates.indexOf(p), 1);
          return { k: 'plate', type: p, t: pick(pool.filter((x) => x.kind === 'geode'), (x) => x.w[band])?.tier ?? 0 };
        }
      }
      return null;
    };
    // The game checks the doubling chance again before every pass, so one roll takes two or three draws of it
    const rolls = (list, band, guard, count) => {
      for (let i = 0; i < count; i++) for (let j = 0; j < (roll() < bonus - 1 ? 2 : 1); j++) { const x = draw(band, guard); if (x) list.push(guard ? { ...x, guard: true } : x); }
    };
    for (let f = 1; f <= upto; f++) {
      if (f < start) { out.push([]); continue; }
      let i = 0;
      roll = () => G.fixedRoll('under', `${n}:${f}`, i++);
      const band = ugBand(f), list = [{ k: 'money', n: pay(L.FIGHT[band]) }];
      rolls(list, band, false, L.WALL_ROLLS);
      if (C.GUARD_EVERY && f % C.GUARD_EVERY === 0) { list.push({ k: 'shards', n: pay(L.GUARD_SHARDS[band]), guard: true }); rolls(list, band, true, L.GUARD_ROLLS); }
      out.push(list);
    }
    return out;
  }
  // What a geode counts for: the shard price of the gem it opens into, a tier higher by chance as the game rolls it. A
  // plate the game already gave turns into its geode, so it counts as that geode.
  function ugGeodeW() {
    const U = UGC();
    return [0, 1, 2, 3].map((t) => {
      let reach = 1, gems = 0;
      for (let k = t; k <= 3; k++) { const stay = k < 3 ? 1 - (+U.GEODE_UP?.[k] || 0) : 1; gems += reach * stay * (+U.GEM_PRICE?.[k] || 0); reach *= 1 - stay; }
      return gems;
    });
  }
  // An item's price in the game (sell value, else Exp. Candy or shop price), only to show the dearest loot first
  const ugItemPrice = (id) => { const C = NS.CONFIG; return +C.SELL?.VALUE?.[id] || +C.EXP_CANDIES?.[id]?.price || +(C.SHOP || []).find((x) => x.id === id && x.price > 0)?.price || 0; };
  // One expedition number from a start floor: the geodes gathered by each floor and the floors of its legendary ones,
  // cached a minute (what the game can give follows the save slowly)
  let ugCache = { stamp: '', map: new Map() };
  function ugForecast(n, start, themeKey = null) {
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    if (!arceus) themeKey = null;   // the tunnel only picks which plate, and plates come only while Arceus is out
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length].join('|');
    if (ugCache.stamp !== stamp) ugCache = { stamp, map: new Map() };
    const id = `${n}|${start}|${themeKey}`;
    if (ugCache.map.has(id)) return ugCache.map.get(id);
    const W = ugGeodeW(), floors = ugLoot(n, start, UG_SCAN, themeKey), geodes = [], legend = [];
    let sum = 0;
    floors.forEach((list, i) => {
      for (const x of list) if (x.k === 'geode' || x.k === 'plate') { sum += W[x.t] || 0; if (x.t === 3) legend.push(i + 1); }
      geodes.push(sum);
    });
    const f = { n, start, floors, geodes, legend };
    ugCache.map.set(id, f);
    return f;
  }
  // What a run to a floor brings: its legendary geodes before anything else, then its geodes, then (in ugGain, below
  // any geode) the floors it clears, as the rest of the loot comes with depth
  const UG_LEGEND = 1e12, UG_GEODE = 1e4;
  const ugGeo = (f, floors) => (floors >= f.start ? f.geodes[Math.min(floors, f.geodes.length) - 1] || 0 : 0);
  const ugLegends = (f, floors) => (floors >= f.start ? f.legend.filter((x) => x <= floors).length : 0);
  const ugGain = (f, floors) => (floors >= f.start ? ugLegends(f, floors) * UG_LEGEND + ugGeo(f, floors) * UG_GEODE + floors - f.start + 1 : 0);
  // The loot of floors from..to added up as the game pays it out
  function ugTally(floors, to) {
    const sum = { money: 0, shards: 0, items: {}, geodes: [0, 0, 0, 0], fossils: [], plates: [] };
    for (const list of floors.slice(0, Math.max(0, to))) {
      for (const x of list) {
        if (x.k === 'money') sum.money += x.n;
        else if (x.k === 'shards') sum.shards += x.n;
        else if (x.k === 'item') sum.items[x.id] = (sum.items[x.id] || 0) + 1;
        else if (x.k === 'geode') sum.geodes[x.t]++;
        else if (x.k === 'fossil') sum.fossils.push(x.id);
        else if (x.k === 'plate') sum.plates.push(x);
      }
    }
    return sum;
  }
  // Who is on a Candy Factory run now, by uid, read from the save as Underground.inCandy reads it (CandyRun.run() may
  // write it): the game keeps them from going
  const ugCandy = () => new Set((Array.isArray(NS.Game.S.candy?.run?.mons) ? NS.Game.S.candy.run.mons : []).map((m) => m?.src));
  // Who can go, as Underground.why has it: in your PC, party and buddy included, not on a Candy Factory run, allowed in
  // Sinnoh while the regions are apart, and not gone yet today. With the sum of their stats now and how their types
  // fare in each tunnel (ugFit), which pick who goes alone first there.
  function ugPool(st) {
    const G = NS.Game, out = [], themes = st.C.THEMES.map((x) => x.key), candy = ugCandy();
    for (const mon of G.S.mons || []) {
      if (!mon?.uid || st.used[mon.uid] || candy.has(mon.uid)) continue;
      try { if (G.can(mon, 'region', 'sinnoh')) continue; } catch { continue; }
      let power = 0;
      try { power = Object.values(G.statsOf(mon)).reduce((s, v) => s + (+v || 0), 0); } catch {}
      out.push({ mon, power, fit: Object.fromEntries(themes.map((th) => [th, ugFit(mon, th)])) });
    }
    return out;
  }
  // How a Pokémon's types fare in a tunnel by the game's type chart: the wild Pokémon and guards there all share one of
  // the tunnel's types, and each side attacks with its best move, its own types getting a bonus. So: the best of its
  // types against the tunnel's, over what the tunnel's types do to it; 1 when either side's types are unknown.
  function ugFit(mon, th) {
    const chart = NS.TYPE_CHART || {}, mine = NS.Game.DEX?.[mon.id]?.types || [], theirs = ugTheme(th)?.types || [];
    if (!mine.length || !theirs.length) return 1;
    const eff = (a, d) => chart[a]?.[d] ?? 1;
    const hit = theirs.reduce((sum, d) => sum + Math.max(...mine.map((a) => eff(a, d))), 0) / theirs.length;
    const take = theirs.reduce((sum, a) => sum + mine.reduce((p, d) => p * eff(a, d), 1), 0) / theirs.length;
    return (hit + 0.5) / (take + 0.5);
  }
  // ---- Teams for each tunnel: the first team, and the second from the Pokémon left ----
  // Found by the game's own simulate, in the game's sandbox, which saves nothing. In each tunnel the UG_SOLO Pokémon
  // strongest there by stats and types each go alone; the UG_TOP deepest alone then go in threes the game lets go
  // together (ugCanGo), the UG_TRY threes deepest alone together first. A number's dice decide close fights at a guard,
  // so the UG_KEEP deepest threes go again on the next numbers too, UG_NUMS in all, and the deepest on average is the
  // team. The second team is found the same way among the Pokémon left, so both can leave together. Each team then
  // starts from the floor you have opened that brings the most on those numbers: legendary geodes, then geodes, then
  // floors. The order a team goes in hardly matters (its Pokémon fight one at a time), so a team goes deepest alone first.
  const UG_SOLO = 12, UG_TOP = 8, UG_TRY = 20, UG_KEEP = 4, UG_NUMS = 3;
  let ugBest = null, ugJob = null;
  // A team's floors in a tunnel from a start floor on a number, each played once a search (the plan meets many the team
  // search played), whatever order its Pokémon go in: the game's simulate gets as deep in any
  async function ugSim(team, themeKey, start, n, job) {
    const key = `${team.map((m) => m.uid).sort().join(',')}|${themeKey}|${start}|${n}`, memo = (job.memo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    if (job.stop) throw new Error('stopped');
    let r = null;
    try { r = await NS.Underground.simulate(team, NS.Underground.themeOf(themeKey), start, n); } catch {}
    job.done++;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const floors = Math.max(0, Math.floor(+r?.floors || 0));
    memo.set(key, floors);
    return floors;
  }
  const ugMean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
  function ugThrees(list) {
    const out = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) for (let c = b + 1; c < list.length; c++) out.push([list[a], list[b], list[c]]);
    return out;
  }
  // A three the game's team picker lets go together, as Game.holdsOne has it: no two of one Pokémon (a shiny one and a
  // plain one of a kind count apart) and no pair it keeps apart (Reshiram with Kyurem or White Kyurem, Zekrom with
  // Kyurem or Black Kyurem)
  const ugCanGo = (ps) => ps.every((p, i) => !NS.Game.holdsOne(ps.slice(0, i).map((q) => q.mon.uid), p.mon));
  async function ugTunnel(th, pool, starts, n0, job) {
    const nums = Array.from({ length: UG_NUMS }, (_, k) => n0 + k), score = (p) => p.power * p.fit[th], alone = new Map();
    // The UG_SOLO strongest there of the Pokémon a set of uids leaves, each gone alone once a search, deepest alone first
    const rank = async (taken) => {
      const list = pool.filter((p) => !taken.has(p.mon.uid)).sort((a, b) => score(b) - score(a)).slice(0, UG_SOLO);
      for (const p of list) if (!alone.has(p)) alone.set(p, await ugSim([p.mon], th, 1, n0, job));
      return list.sort((a, b) => alone.get(b) - alone.get(a) || score(b) - score(a));
    };
    // Each three's floors on each number, by its uids: a later search meets threes an earlier one played
    const played = new Map();
    const play = async (ps, k) => {
      const key = ps.map((p) => p.mon.uid).sort().join('|');
      if (!played.has(key)) played.set(key, { ps, at: [] });
      const x = played.get(key);
      if (x.at[k] == null) x.at[k] = await ugSim(ps.map((p) => p.mon), th, 1, nums[k], job);
      return x;
    };
    // The three going deepest here among the Pokémon a set of uids leaves
    const pick = async (taken) => {
      const free = (await rank(taken)).slice(0, UG_TOP), sum = (ps) => ps.reduce((s, p) => s + alone.get(p), 0);
      const tried = [];
      for (const ps of ugThrees(free).filter(ugCanGo).sort((a, b) => sum(b) - sum(a)).slice(0, UG_TRY)) tried.push(await play(ps, 0));
      const few = tried.sort((a, b) => b.at[0] - a.at[0]).slice(0, UG_KEEP);
      for (const x of few) for (let k = 1; k < UG_NUMS; k++) await play(x.ps, k);
      return few.sort((a, b) => ugMean(b.at) - ugMean(a.at))[0] || null;
    };
    // A three found, from the start floor you have opened bringing the most on those numbers
    const team = async (x) => {
      const mons = x.ps.map((p) => p.mon), worth = (s, at) => ugMean(at.map((r, k) => ugGain(ugForecast(nums[k], s, th), r)));
      let best = { start: 1, at: x.at, value: worth(1, x.at) };
      for (const s of starts.slice(1)) {
        const at = [];
        for (const n of nums) at.push(await ugSim(mons, th, s, n, job));
        if (at.every((r) => r < s)) break;   // it falls on the floor it starts on: deeper starts are no better
        const value = worth(s, at);
        if (value > best.value) best = { start: s, at, value };
      }
      return { mons, start: best.start, nums, at: best.at, floors: Math.round(ugMean(best.at)), value: best.value };
    };
    const first = await pick(new Set()), second = first && await pick(new Set(first.ps.map((p) => p.mon.uid)));
    const teams = [];
    for (const x of [first, second].filter(Boolean)) teams.push(await team(x));
    // With the search itself, for the order's teams
    return { teams, pick };
  }
  async function ugFindTeams(st, job) {
    const pool = ugPool(st), themes = st.C.THEMES.map((x) => x.key), starts = ugStarts(st);
    const out = { n0: st.n, day: st.day, pool: pool.length, rows: [], plan: null };
    if (pool.length < 3) return out;
    // The simulations the tunnels and the order take at most, for the progress bar (the order's second round adds its own)
    const k = Math.min(UG_TOP, pool.length), one = Math.min(UG_TRY, k * (k - 1) * (k - 2) / 6) + UG_KEEP * (UG_NUMS - 1) + (starts.length - 1) * UG_NUMS;
    const per = Math.min(UG_SOLO, pool.length) + 2 * one, hold = Math.min(st.left, UG_HOLD), known = ugBays(st).filter((b) => b.next).length;
    job.total = themes.length * per + known * ((2 * hold + 1) * starts.length + UG_TRY + UG_KEEP * (UG_NUMS - 1));
    const searches = new Map();
    for (const [i, th] of themes.entries()) {
      const { teams, pick } = await ugTunnel(th, pool, starts, st.n, job);
      out.rows.push({ th, teams });
      searches.set(th, pick);
      job.done = Math.max(job.done, (i + 1) * per);
    }
    out.plan = await ugPlanBays(st, out.rows, searches, job);
    return out;
  }
  async function ugFind() {
    const st = ugState();
    if (ugJob || !st || !st.left) return;
    const job = ugJob = { done: 0, total: 1, stop: false };
    const beat = setInterval(() => render(), 500);
    try { ugBest = await ugFindTeams(st, job); } catch { if (!job.stop) ugBest = { n0: st.n, day: st.day, rows: [], failed: true }; }
    finally { clearInterval(beat); ugJob = null; render(true); }
  }
  // ---- Dispatch order: which of today's next numbers each bay's known tunnel takes ----
  // A number brings what it brings whoever goes (ugLoot) and the next expedition always takes the next number, so a
  // team is worth most on the numbers whose geodes only it reaches: a strong team waits for those while weaker ones
  // take the numbers before. Each bay whose next tunnel is known takes one of today's next UG_HOLD numbers with that
  // tunnel's first or second team, from the start floor bringing the most on that very number in the game's simulate
  // (legendary geodes, then geodes, then floors, as in ugGain), or with none of them when it is free now. A number the
  // plan leaves still goes later today, from a bay come back with a team like most, so on each number a team counts
  // for what it brings beyond what most of these teams bring there. The plan is the choice counting the most in
  // all (of two alike, the one bringing more) with no Pokémon going twice, the next number from a bay free now (one
  // has to go first) and no free bay idle while a number is open. A bay kept back waits, so each number later counts a
  // common geode less (UG_LATE floors at least). When every bay goes once in the plan and the game's draws leave no
  // choice of the tunnels they go to next (ugDrawn), each of those tunnels may take a number after them with a team of
  // its own reaching more legendary geodes there than most: so a team can be kept for a tunnel no bay has drawn yet. A
  // number no bay takes goes in between from a bay come back.
  const UG_HOLD = 6, UG_LATE = 10;
  // The tunnels the bays go to next once each has gone once more, when the game's draws leave no choice: the same
  // different tunnels whatever order the bays go in and whatever each draw gives, else null. Underground.send draws a
  // bay's next tunnel as it leaves, at random among those neither where it goes nor where another bay is or goes next,
  // leaving out fewer when none is left: with three bays and six tunnels, always the three this round does not go to.
  function ugDrawn(st) {
    const keys = st.C.THEMES.map((x) => x.key), all = ugBays(st), sets = new Set();
    if (!all.length || all.length > 4 || all.some((b) => !b.next)) return null;
    const go = (state, left) => {
      if (!left.length) { sets.add(state.map((s) => s.next).sort().join('|')); return; }
      for (const b of left) {
        const T = state[b].next, others = state.filter((_, j) => j !== b);
        const ex = [[T], others.map((s) => s.slot || s.next), others.map((s) => s.next)];
        let cands = [];
        for (let n = ex.length; n >= 0 && !cands.length; n--) { const out = new Set(ex.slice(0, n).flat()); cands = keys.filter((k) => !out.has(k)); }
        for (const c of cands) go(state.map((s, j) => (j === b ? { slot: T, next: c } : s)), left.filter((x) => x !== b));
      }
    };
    go(all.map((b) => ({ slot: b.slot?.theme || null, next: b.next })), all.map((b) => b.bay));
    const [one, ...more] = [...sets], list = one ? one.split('|') : [];
    return !more.length && list.length && new Set(list).size === list.length ? list : null;
  }
  async function ugPlanBays(st, rows, searches, job) {
    const K = Math.min(st.left, UG_HOLD), starts = ugStarts(st), late = Math.max(UG_LATE, (ugGeodeW()[0] || 0) * UG_GEODE);
    const teamsOf = (th) => rows.find((r) => r.th === th)?.teams || [];
    const bays = ugBays(st).filter((b) => b.next).map((b) => ({ bay: b.bay, th: b.next, free: !b.slot || !!b.prog?.done, teams: teamsOf(b.next) }));
    if (!K || !bays.length) return null;
    const drawn = bays.length < K ? (ugDrawn(st) || []).map((th) => ({ bay: null, th, drawn: true, teams: teamsOf(th) })) : [];
    const all = [...bays, ...drawn];
    if (drawn.length) job.total += drawn.reduce((s, d) => s + d.teams.length, 0) * (K - bays.length) * starts.length;
    // Three Pokémon on number p from the start floor bringing the most there
    const play = async (mons, th, p) => {
      let top = null;
      for (const s of starts) {
        const floors = await ugSim(mons, th, s, st.n + p, job);
        if (s > 1 && floors < s) break;   // it falls on the floor it starts on: deeper starts are no better
        const value = ugGain(ugForecast(st.n + p, s, th), floors);
        if (!top || value > top.value) top = { start: s, floors, value };
      }
      return top;
    };
    // The tunnels drawn go only after every bay has gone once. Each tunnel team's floors and start floor on each number
    // it may take, kept by tunnel, team and number for the tunnel rows
    const opts = [], runs = new Map();
    for (const b of all) {
      const list = b.free ? Array.from({ length: K }, (_, p) => ({ k: null, p, value: 0 })) : [];
      for (const [k, team] of b.teams.entries()) for (let p = b.drawn ? bays.length : 0; p < K; p++) {
        const top = await play(team.mons, b.th, p);
        runs.set(`${b.th}|${k}|${st.n + p}`, { start: top.start, floors: top.floors });
        list.push({ k, p, ...top });
      }
      opts.push(list);
    }
    // What a number brings to a team like most of these: the lower middle of what they bring there
    const usual = Array.from({ length: K }, (_, p) => {
      const vs = opts.flat().filter((o) => o.k != null && o.p === p).map((o) => o.value).sort((a, b) => a - b);
      return vs.length ? vs[(vs.length - 1) >> 1] : 0;
    });
    const at = new Set(), taken = new Set(), picks = [];
    let best = null;
    const keep = (score, sum) => { if (!best || score > best.score + 0.5 || (score > best.score - 0.5 && sum > best.sum)) best = { score, sum, picks: [...picks] }; };
    const add = (i, o) => {
      const uids = o.k == null ? [] : all[i].teams[o.k].mons.map((m) => m.uid);
      if (at.has(o.p) || uids.some((u) => taken.has(u))) return null;
      at.add(o.p); uids.forEach((u) => taken.add(u)); picks.push({ ...o, i });
      return uids;
    };
    const drop = (o, uids) => { picks.pop(); uids.forEach((u) => taken.delete(u)); at.delete(o.p); };
    // Each tunnel drawn takes one of the numbers from the first after this round, only when its team reaches more
    // legendary geodes there than most (what a bay picked with none would get is not known yet, so less is not worth
    // taking Pokémon for); waiting within that round counts as it does for a bay
    const legends = (v) => Math.floor(v / UG_LEGEND);
    const again = (j, first, score, sum) => {
      if (j === drawn.length) return keep(score, sum);
      again(j + 1, first, score, sum);
      for (const o of opts[bays.length + j]) {
        if (o.p < first || legends(o.value) <= legends(usual[o.p])) continue;
        const uids = add(bays.length + j, o);
        if (!uids) continue;
        again(j + 1, first, score + o.value - usual[o.p] - (o.p - first) * late, sum + o.value);
        drop(o, uids);
      }
    };
    const walk = (i, score, sum) => {
      if (i === bays.length) {
        const idle = bays.some((b, j) => b.free && !picks.some((x) => x.i === j)) && at.size < K;
        if (idle || (bays.some((b) => b.free) && !picks.some((x) => x.p === 0 && bays[x.i].free))) return;
        if (drawn.length && picks.length === bays.length) return again(0, Math.max(...picks.map((x) => x.p)) + 1, score, sum);
        return keep(score, sum);
      }
      walk(i + 1, score, sum);
      for (const o of opts[i]) {
        const uids = add(i, o);
        if (!uids) continue;
        walk(i + 1, score + (o.k == null ? 0 : o.value - usual[o.p]) - o.p * late, sum + o.value);
        drop(o, uids);
      }
    };
    walk(0, 0, 0);
    // Then each pick, in the order of its number, sends the three going deepest in its tunnel of the Pokémon the other
    // picks leave, from the start floor bringing the most on its number, when they bring more than the team picked (a
    // free bay picked with none, always): a second team picked only because its first went elsewhere is often beaten
    // by the best of what is left
    const chosen = (best?.picks || []).sort((a, b) => a.p - b.p);
    const uidsOf = (x) => (x.k == null ? x.rest || [] : all[x.i].teams[x.k].mons).map((m) => m.uid);
    for (const x of chosen) {
      const b = all[x.i], got = await searches.get(b.th)?.(new Set(chosen.filter((y) => y !== x).flatMap(uidsOf)));
      if (!got) continue;
      const mons = got.ps.map((p) => p.mon), top = await play(mons, b.th, x.p);
      if (x.k != null && x.value >= top.value) continue;
      // Those three may be a team of its tunnel after all, named so
      const key = (ms) => ms.map((m) => m.uid).sort().join('|'), k = b.teams.findIndex((t) => key(t.mons) === key(mons));
      Object.assign(x, top, k >= 0 ? { k, rest: null } : { k: null, rest: mons });
    }
    const steps = Array.from({ length: K }, (_, p) => ({ n: st.n + p, bay: null }));
    for (const x of chosen) {
      const b = all[x.i];
      steps[x.p] = { n: st.n + x.p, bay: b.bay, drawn: !!b.drawn, th: b.th, k: x.k, mons: x.k == null ? x.rest || null : b.teams[x.k].mons, start: x.start || 1, floors: x.floors || 0 };
    }
    return { steps, more: st.left - K, drawn: drawn.map((d) => d.th), runs };
  }
  // The plan's numbers still to come by bay, while the plan is today's and the bay has not gone since (its next tunnel
  // is still the one planned)
  function ugPlanOf(st) {
    const out = new Map(), plan = ugBest?.plan;
    if (!plan || ugBest.day !== st.day) return out;
    const next = new Map(ugBays(st).map((b) => [b.bay, b.next]));
    for (const x of plan.steps) if (x.bay != null && x.n >= st.n && next.get(x.bay) === x.th) out.set(x.bay, x);
    return out;
  }
  // ---- Apply: a number's team put in its bay, as the Underground screen's team picker does; never sent ----
  // A bay's team lives in the save (Game.eventTeam('under:<bay>')), a Pokémon in one bay's team at most. Its start
  // floor lives in that screen, which reads pc-ug-from as the game loads and keeps it in hand: so it is picked through
  // the screen's own start-floor picker while the screen is on the page, and otherwise is left to pick there.
  const ugTeamKey = (bay) => `under:${bay}`;
  // The start floor the game sends a bay from: the screen's pick for it, as saved, while still open to you
  function ugFromOf(st, bay) {
    let from = 1;
    try { from = +JSON.parse(localStorage.getItem('pc-ug-from'))?.[bay] || 1; } catch {}
    return ugStarts(st).includes(from) ? from : 1;
  }
  // Whether a bay's team is a step's three, in any order
  function ugHolds(x) {
    const team = NS.Game.eventTeam(ugTeamKey(x.bay));
    return team.length === x.mons.length && x.mons.every((m) => team.includes(m.uid));
  }
  // Puts a number's team in its bay when the bay is free or back and its three can still go together (in the PC, not
  // gone today or on a Candy Factory run, allowed in Sinnoh, kept apart by nothing), else marks it to work out again
  function ugApply(n) {
    const G = NS.Game, st = ugState(), x = [...ugPlanOf(st).values()].find((y) => y.n === n);
    const b = x?.mons && ugBays(st).find((y) => y.bay === x.bay);
    if (!b || (b.slot && !b.prog?.done)) return false;
    const candy = ugCandy(), mons = x.mons.map((m) => G.getMon(m.uid));
    const allowed = (m) => { try { return G.can(m, 'region', 'sinnoh') == null; } catch { return false; } };
    if (mons.some((m) => !m || st.used[m.uid] || candy.has(m.uid) || !allowed(m)) || !ugCanGo(mons.map((mon) => ({ mon })))) {
      ugBest.stale = n;
      return false;
    }
    const uids = mons.map((m) => m.uid);
    for (const y of ugBays(st)) {
      if (y.bay === x.bay) continue;
      const team = G.eventTeam(ugTeamKey(y.bay));
      for (let i = team.length - 1; i >= 0; i--) if (uids.includes(team[i])) team.splice(i, 1);
    }
    const team = G.eventTeam(ugTeamKey(x.bay));
    team.splice(0, team.length, ...uids);
    G.save();
    // The screen's own picker takes the start floor, saves it and draws the screen again
    const pick = document.querySelector(`#ug-root select[data-ug-from="${x.bay}"]`);
    if (pick && ugFromOf(st, x.bay) !== x.start && [...pick.options].some((o) => +o.value === x.start)) {
      pick.value = String(x.start);
      pick.dispatchEvent(new Event('change', { bubbles: true }));
    }
    try { NS.App.refresh(); } catch {}
    return true;
  }
  // ---- Mining record: each team's deepest expedition ----
  // Underground.send settles an expedition when it leaves and keeps it in its bay until collected, so each one seen
  // there counts once, by its id: its Pokémon as a team (by their uids, in any order, for this trainer), with that
  // team's deepest floor, the tunnel, start floor and day of that run, and how many times the team went.
  const UG_LOG_TEAMS = 40, UG_LOG_SEEN = 50;
  function ugLogOf(v) {
    const ok = !!v && typeof v === 'object' && Array.isArray(v.teams) && Array.isArray(v.seen), int = (x, min) => Number.isInteger(x) && x >= min;
    const teams = ok ? v.teams.filter((e) => e && typeof e.k === 'string' && Array.isArray(e.mons) && e.mons.length && e.mons.every((m) => m && int(m.id, 1)) && int(e.best, 0) && int(e.runs, 1)) : [];
    return {
      teams: teams.slice(0, UG_LOG_TEAMS).map((e) => ({ k: e.k, who: typeof e.who === 'string' ? e.who : '', mons: e.mons.slice(0, 3).map((m) => ({ id: m.id, s: m.s === true })), best: e.best, runs: e.runs, th: typeof e.th === 'string' ? e.th : '', from: int(e.from, 1) ? e.from : 1, at: Number.isFinite(e.at) ? e.at : 0 })),
      seen: ok ? v.seen.filter((x) => typeof x === 'string').slice(-UG_LOG_SEEN) : [],
    };
  }
  let ugLog = ugLogOf(store.get('ugLog', null));
  const ugSlotId = (s) => (s && (typeof s.id === 'string' || typeof s.id === 'number') ? String(s.id) : null);
  function ugRecord() {
    const slots = NS?.Game?.S?.under?.slots;
    if (!Array.isArray(slots) || !slots.some((s) => { const id = ugSlotId(s); return id && s.res && !ugLog.seen.includes(id); })) return;
    ugLog = ugLogOf(store.get('ugLog', null));   // another tab may have written it since
    const who = trainerKey();
    let changed = false;
    for (const s of slots) {
      const id = ugSlotId(s), mons = Array.isArray(s?.mons) ? s.mons.filter((m) => m && m.uid != null && Number.isInteger(m.id) && m.id > 0).slice(0, 3) : [];
      if (!id || ugLog.seen.includes(id) || !mons.length || !s.res) continue;
      const k = mons.map((m) => String(m.uid)).sort().join('|'), floors = Math.max(0, Math.floor(+s.res.floors || 0));
      let e = ugLog.teams.find((x) => x.k === k && x.who === who);
      if (!e) ugLog.teams.push((e = { k, who, mons: [], best: -1, runs: 0, th: '', from: 1, at: 0 }));
      e.mons = mons.map((m) => ({ id: m.id, s: !!m.shiny }));
      e.runs++;
      if (floors > e.best) Object.assign(e, { best: floors, th: typeof s.theme === 'string' ? s.theme : '', from: Math.max(1, Math.floor(+s.from || 1)), at: Number.isFinite(+s.start) ? +s.start : 0 });
      ugLog.seen.push(id);
      changed = true;
    }
    if (!changed) return;
    ugLog.teams.sort((a, b) => b.best - a.best);
    ugLog = { teams: ugLog.teams.slice(0, UG_LOG_TEAMS), seen: ugLog.seen.slice(-UG_LOG_SEEN) };
    store.set('ugLog', ugLog);
  }

  // ---------- Battles: the chance to win a fight, and the best team in the box for it ----------
  // A fight is played by the game's own battle engine on a copy of the save, as the game's Underground planner plays
  // expeditions (Game.sandbox: the game's save does nothing in there, and the real save stays as it was). Each run seeds
  // the game's dice, so on the same run two teams meet the same rolls and the better one shows in fewer runs.
  const BT_SCREEN = 8, BT_FINAL = 60, BT_MS = 15000;
  // A Candy Factory run goes on until the team falls, so fewer of them; its floors count out of BT_TOP
  const BT_CANDY_SCREEN = 3, BT_CANDY_FINAL = 12, BT_TOP = 1000;
  // A Battle Tower run also goes on until no Pokémon is left: as many as the time allows, at least BT_TOWER_MIN and at
  // most BT_TOWER_RUNS, for a fresh run and as many again for the run under way
  const BT_TOWER_MIN = 4, BT_TOWER_RUNS = 30;
  // Of two raid teams winning as often, the one taking the boss down in this share of the other's turns or fewer counts
  // as faster: each loop of a raid throws one ball, so the faster team throws more of them
  const BT_RAID_FASTER = 0.97;
  const BT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  let btRes = {}, btJob = null, btAll = null;
  // The tab picked on the Battles page: a kind of fight (the game's Raids page as one: Arceus, the raids, the daily
  // modes and the Battle Tower) and, for legend zones and Elite legends, a region. One with no fight left falls back to
  // the first with one; one kept from an earlier version (the daily modes' or the Tower's own) to the Raids one.
  const BT_VIEWS = ['raid', 'zone', 'elite', 'league', 'gym'];
  let btView = oneOf(store.get('btView', 'raid'), BT_VIEWS, 'raid'), btReg = String(store.get('btReg', '') || '');
  const btZone = (f) => f.kind === 'zone' || f.kind === 'elite';
  // The fights the game's Raids page holds
  const btHub = (f) => f.kind === 'wb' || f.kind === 'raid' || f.kind === 'bloc' || f.kind === 'candy' || f.kind === 'tower';
  const btYield = () => new Promise((resolve) => setTimeout(resolve, 0));
  // The fights: legend zones whose legend is still to catch, the next Elite tier of each caught legend and of each
  // league, the gyms of the chapter played and of the furthest one reached; then, as the game's Raids page lists them,
  // Arceus, today's raids, the daily modes and the Battle Tower.
  function btFights() {
    const LZ = NS.LegendZones, adv = ADV(), list = [];
    if (!LZ?.ZONES || !adv) return list;
    const tiers = NS.CONFIG.ELITE?.TIERS || [];
    for (const z of [...LZ.ZONES, ...(LZ.ROAM_ZONES || [])]) {
      if (z.wb) continue;
      try {
        // A legend still to catch in a region reached; an Elite tier needs the legend caught, so its region was reached
        const st = LZ.state(z), tier = (LZ.eliteBest(z.id) || 0) + 1;
        if (!z.roam && regionOpen(z.region) && (st === 'open' || st === 'closed' || st === 'sealed')) list.push({ kind: 'zone', key: `zone:${z.id}`, id: z.id, reg: z.region, foe: LZ.foe(z) ?? z.id, state: st, team: `zone:${z.id}` });
        if (tiers.includes(tier) && LZ.eliteShown(z)) list.push({ kind: 'elite', key: `elite:${z.id}:${tier}`, id: z.id, reg: z.region, foe: LZ.eliteFoe(z) ?? z.id, tier, shut: !LZ.eliteOpen(z), team: `zone:${z.id}` });
      } catch {}
    }
    for (const r of NS.STORY.REGIONS || []) {
      try {
        const tier = (LZ.leagueBest(r.key) || 0) + 1;
        if (tiers.includes(tier) && LZ.leagueOpen(r.key)) list.push({ kind: 'league', key: `league:${r.key}:${tier}`, reg: r.key, tier, team: `league:${r.key}` });
      } catch {}
    }
    for (const ch of new Set([adv.chapter | 0, adv.unlocked | 0])) {
      const gym = NS.STORY.CHAPTERS[ch]?.steps?.find((s) => s.kind === 'gym'), reg = regionOfCh(ch);
      if (gym && reg && regionOpen(reg)) list.push({ kind: 'gym', key: `gym:${ch}`, ch, reg, gym, here: ch === (adv.chapter | 0) });
    }
    // Arceus while its shield can be hit or it can be caught, and today's raids
    try { const w = btWorldBoss(); if (w) list.push(w); } catch {}
    try { list.push(...btRaidDays()); } catch {}
    // The Candy Factory and the Pokéblock boss once open, with today's type or boss as the game loaded it (none before
    // it has); whether it was played today and the record read from the save
    try {
      const CR = NS.CandyRun, S = NS.Game.S;
      if (CR?.unlocked()) { const day = CR.today(); list.push({ kind: 'candy', key: `candy:${day?.day || ''}`, team: CR.TEAM_KEY, day, from: 1, played: !!day && S.candy?.played === day.day, best: +S.candy?.best || 0 }); }
    } catch {}
    try {
      const BB = NS.BlocBoss;
      if (BB?.unlocked()) { const day = BB.today(); list.push({ kind: 'bloc', key: `bloc:${day?.day || ''}`, team: BB.TEAM_KEY, day, played: !!day && NS.Game.S.bloc?.played === day.day }); }
    } catch {}
    // The Battle Tower once open (Hoenn beaten), with this week's record and the run under way read from the save as it
    // stands: the Tower's own getters would set their record up in the save
    try {
      const TW = NS.Tower, S = NS.Game.S, week = TW?.weekKey();
      if (week && typeof TW.finish === 'function' && (NS.Game.regionDone('hoenn') || S.tower?.ignoreLock)) {
        list.push({ kind: 'tower', key: `tower:${week}`, week, best: S.tower?.best?.week === week ? +S.tower.best.floor || 0 : 0, floor: S.tower?.run?.week === week ? +S.tower.run.floor || 1 : 0 });
      }
    } catch {}
    return list;
  }
  // Who may fight here: a daily mode's own rule; in a raid or against Arceus anyone, as their team pickers ask nothing
  // (Arceus's those who attacked today rest, which its plan keeps to); else the game's link rule for the zone or for
  // the region
  const btDaily = (f) => f.kind === 'bloc' || f.kind === 'candy';
  const btCan = (f, m) => { try { return f.kind === 'raid' || f.kind === 'wb' || (btDaily(f) ? !!(f.kind === 'bloc' ? NS.BlocBoss : NS.CandyRun).allowed(m) : NS.Game.can(m, btZone(f) ? 'zone' : 'region', btZone(f) ? f.id : f.reg) == null); } catch { return false; } };
  const btSize = (f) => (f.kind === 'bloc' ? NS.CONFIG.BLOC_BOSS?.TEAM : f.kind === 'candy' ? NS.CONFIG.CANDY_RUN?.TEAM : f.kind === 'raid' ? NS.CONFIG.RAID?.MINE : 0) || NS.CONFIG.TEAM_SIZE || 6;
  // The game's team rules, asked of its own functions: one of each Pokémon (of each species in Elite and league
  // fights), no pair it keeps apart (Reshiram or Zekrom with Kyurem), and in Elite one legendary or mythical at most.
  // The daily modes' pickers ask only who may go; a raid's keeps your two to its rules for a zone.
  function btFits(f, uids) {
    if (btDaily(f)) return true;
    const G = NS.Game, check = () => (f.kind === 'elite' ? G.eliteTeam(uids).length === uids.length
      : f.kind === 'league' ? G.oneSpecies(uids).length === uids.length
      : uids.every((u, i) => !G.holdsOne(uids.slice(0, i), G.getMon(u))));
    if (uids.every((u) => G.getMon(u))) return check();
    // The rules look their Pokémon up in the box: with one out on an expedition they are asked in the game's sandbox, on
    // a copy of the save holding those out too
    const S = G.S;
    return G.sandbox({ ...S, mons: [...S.mons, ...btAwayMons()] }, check);
  }
  // The team the game holds for a fight, as its team screen shows it: the fight's own team or else the main one, without
  // the Pokémon the zone does not let in (the game drops those itself); for a daily mode or a raid its own team, as many
  // as go
  function btHeld(f) {
    const G = NS.Game, S = G.S, has = (u) => !!G.getMon(u);
    if (btDaily(f) || f.kind === 'raid') return (S.eventTeams?.[f.team] || []).filter((u) => has(u) && btCan(f, G.getMon(u))).slice(0, btSize(f));
    const own = f.kind === 'gym' ? [] : (S.eventTeams?.[f.team] || []).filter((u) => has(u) && (!btZone(f) || btCan(f, G.getMon(u))));
    return own.length ? own : (S.team || []).filter(has);
  }
  // The team the game sends now, picked as it picks it: the team held, cut down by the fight's rules, then without the
  // Pokémon the region does not let in; a daily mode's or a raid's as held
  function btTeamNow(f) {
    const G = NS.Game, list = btHeld(f);
    if (btDaily(f) || f.kind === 'raid') return list;
    return (f.kind === 'elite' ? G.eliteTeam(list) : f.kind === 'league' ? G.oneSpecies(list) : list).filter((u) => btCan(f, G.getMon(u)));
  }
  // The steps of the fight as the game lays them out when it starts it, from the first one played to the last
  function btStage(f, adv) {
    const C = NS.CONFIG, LZ = NS.LegendZones, ST = NS.STORY;
    if (btZone(f)) {
      // As the game enters a zone: four wild battles on the way, then the legend; an Elite tier is the legend alone
      const z = LZ.get(f.id), elite = f.kind === 'elite' ? f.tier : null, J = C.LEGEND_ZONE;
      const at = { name: z.zone, bg: z.bg, fallback: z.fallback, scene: z.scene, sky: z.sky, habitat: z.habitat, ch: adv.chapter, ...('weather' in z ? { weather: z.weather } : {}) };
      adv.zone = { id: z.id, foe: f.foe, level: elite ? C.MAX_LEVEL : z.level, back: adv.chapter, ...(elite ? { elite } : {}) };
      const way = !elite && z.areas?.length ? Array.from({ length: J.WILD }, () => ({ ...at, type: 'wild', way: true, dexCh: ST.firstChapterOf(z.region), dex: [1, z.dex[1]], areas: z.areas, lv: [z.level - J.WILD_LV[0], z.level - J.WILD_LV[1]] })) : [];
      adv.nodes = [...way, { ...at, type: 'static', id: f.foe, level: elite ? C.MAX_LEVEL : z.level, zone: z.id, ...(elite ? { elite } : {}) }];
      return { from: 0, to: adv.nodes.length - 1 };
    }
    if (f.kind === 'league') {
      // As the game starts a league in Elite: each member at full level, behind the Pokémon Center of their chapter
      const nodes = [];
      for (const ch of ST.chaptersOf(f.reg)) {
        if (!ST.CHAPTERS[ch]?.league) continue;
        const steps = ST.CHAPTERS[ch].steps, heal = steps.find((s) => s.kind === 'heal');
        let g = steps.find((s) => s.kind === 'gym');
        if (!g) continue;
        if (g.atNight && NS.DAYTIME?.phase().key === 'night') g = { ...g, ...g.atNight };
        const at = { name: g.name, bg: g.bg, fallback: g.fallback, scene: g.scene, ch };
        if (heal) nodes.push({ ...at, name: heal.name, type: 'heal', bg: 'pokecenter', fallback: heal.bg });
        nodes.push({ ...at, type: 'gym', gym: { ...g, badge: null, keep: false, power: (g.power || 1) * (C.ELITE.LEAGUE?.POWER?.[f.tier] ?? 1) }, leagueElite: f.tier, team: g.team.map(([id]) => [id, C.MAX_LEVEL]) });
      }
      adv.league = { reg: f.reg, tier: f.tier, back: adv.chapter, tries: 1 };
      adv.nodes = nodes;
      return { from: 0, to: nodes.length - 1 };
    }
    // A gym: its chapter built afresh, played from the gym's first trainer to the leader, the team healed at the door
    adv.chapter = f.ch;
    NS.Adventure.buildChapter(f.ch);
    const to = adv.nodes.findIndex((n) => n.type === 'gym');
    if (to < 0) throw new Error('no gym');
    let from = to;
    while (from > 0 && adv.nodes[from - 1].type === 'trainer' && (adv.nodes[from - 1].gymTrainer || adv.nodes[from - 1].name === adv.nodes[to].name)) from--;
    return { from, to };
  }
  // The Pokémon met, for the game's matchup reckoning: the legend, or every trainer's and leader's Pokémon on the way;
  // the Pokéblock boss or the raid's; for the Candy Factory, some of the day's type, at 100 as past its first floors
  function btFoes(f) {
    const C = NS.CONFIG, G = NS.Game;
    if (f.kind === 'bloc') return [{ id: f.day.boss, level: 100, boss: true }];
    if (f.kind === 'raid') return [{ id: f.boss, level: C.RAID?.LEVEL || 100, boss: true }];
    if (f.kind === 'candy') return NS.CandyRun.poolOf(f.day.type).slice(0, 12).map((d) => ({ id: d.id, level: 100, boss: false }));
    if (btZone(f)) return [{ id: f.foe, level: f.kind === 'elite' ? C.MAX_LEVEL : NS.LegendZones.get(f.id).level, boss: true, ...(f.kind === 'elite' ? { rank: f.tier, elite: f.tier } : {}) }];
    const seen = new Map();
    G.sandbox(JSON.parse(JSON.stringify(G.S)), () => {
      const adv = NS.Adventure.ensure(), span = btStage(f, adv);
      for (const n of adv.nodes.slice(span.from, span.to + 1)) {
        for (const [id, level] of n.team || n.gym?.team || (n.pool || []).map((p) => [p.id, p.max])) if (id && !seen.has(id)) seen.set(id, { id, level: level || C.MAX_LEVEL, boss: false });
      }
    });
    return [...seen.values()];
  }
  // When to play a zone or Elite fight: now (null), or, shut now by its time or moon window, as when it next opens, since
  // the game sends a team out of a shut zone at its first step. Found with the game's own check on its clock, an hour at
  // a time up to a month ahead; NaN when it does not open.
  function btWhen(f) {
    const G = NS.Game, LZ = NS.LegendZones;
    if (!btZone(f) || !LZ.shut(f.id)) return null;
    const t0 = G.now();
    try {
      for (let h = 1; h <= 24 * 32; h++) { G.setClock(t0 + h * HOUR); if (!LZ.shut(f.id)) return t0 + h * HOUR; }
    } finally { G.setClock(null); }
    return NaN;
  }
  // One run of the fight in the game's engine, on a copy of the save holding only the team, at the time given (on the
  // game's clock, as its own catch-up sets it). Won on the game's victory at the last step; lost on its defeat, on the
  // legend fleeing once the team is down (the game then moves on as after a win), or on leaving the steps any other way.
  // A loss also tells how far it got (steps cleared, and the share of the foes' health taken), which steers the search
  // while the teams tried lose.
  function btTrial(f, state, seed, when = null) {
    const G = NS.Game, A = NS.Adventure;
    let r = { win: false, prog: 0 };
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      if (when != null) G.setClock(when);
      try {
        const S = G.S, adv = A.ensure(), team = [...S.team];
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        // Going to the fight's region over a link swaps in the team kept on that side: the team tried goes back in
        G.enterRegion(f.reg);
        Object.assign(S, { team, road: null, eventTeams: {} });
        const span = btStage(f, adv), nodes = adv.nodes;
        adv.node = span.from;
        G.healTeam();
        if (adv.league) adv.league.team = [...G.activeTeam()];
        for (let i = 0; i < 20000; i++) {
          const b = adv.battle, at = adv.node, ev = A.step() || [], has = (t) => ev.some((e) => e?.type === t);
          if (at === span.to && has('victory')) { r = { win: true, prog: 1 }; return; }
          if (has('defeat') || (at === span.to && has('fled')) || adv.nodes !== nodes || adv.node > span.to) {
            const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
            r = { win: false, prog: Math.min(1, Math.max(0, (at - span.from + (all ? 1 - left / all : 0)) / (span.to - span.from + 1))) };
            return;
          }
        }
      } finally { G.setDice(null); if (when != null) G.setClock(null); }
    });
    return r;
  }
  // One Candy Factory run in the game's engine, on a copy of the save holding only the team: a fresh run of today's
  // from floor 1, started as the game starts it and played until the team falls, the game's own end of the run. Scored
  // by the floor reached. The game's Candy module keeps a run's Pokémon in a cache of its own, which the run's end
  // empties; so none is worked out while a real run is under way.
  function btCandyTrial(f, state, seed) {
    const G = NS.Game, A = NS.Adventure;
    let r = { win: false, prog: 0, floor: 0 };
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      try {
        const adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        if (!A.startTower(false, 'candy', f.from)) return;
        for (let i = 0; i < 500000 && adv.tower; i++) {
          const end = (A.step() || []).find((e) => e?.type === 'towerEnd');
          if (end) { const floor = Math.max(0, +end.floor || 0); r = { win: false, prog: floor / BT_TOP, floor }; return; }
        }
      } finally { G.setDice(null); }
    });
    return r;
  }
  // One Battle Tower run of this week in the game's engine, on a copy of the save, started as the game starts it: from the
  // run under way, or for a fresh one from none, so the game starts it at floor 1 with the whole box. Played until no
  // Pokémon can go on, the game's own end of the run, and scored by the floors cleared. The copy's week record is put
  // out of reach, so no run sets a record, queues one for the leaderboard or posts one to the game's news feed. The
  // game's Tower module keeps a run's Pokémon in a cache of its own, which its finish empties: it is called on the copy
  // before the run, so the run plays the copy's Pokémon and never the save's, and after it, so the game reads the save's.
  function btTowerTrial(f, state, seed, fresh) {
    const G = NS.Game, A = NS.Adventure, TW = NS.Tower;
    let r = null;
    G.sandbox(state, () => {
      G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
      try {
        const S = G.S, run = fresh ? null : S.tower?.run || null;
        TW.finish();
        Object.assign(S.tower, { run, best: { week: f.week, floor: Number.MAX_SAFE_INTEGER, ms: 0 } });
        const adv = A.ensure();
        Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
        if (!A.startTower(false, 'tower')) return;
        const from = +S.tower.run?.floor || 1, left = TW.left();
        for (let i = 0; i < 5000000 && adv.tower; i++) {
          const end = (A.step() || []).find((e) => e?.type === 'towerEnd');
          if (end) { r = { floor: Math.max(0, +end.floor || 0), from, left }; return; }
        }
      } finally { G.setDice(null); try { TW.finish(); } catch {} }
    });
    return r;
  }
  // How far the Battle Tower goes this week. The game fields its team itself, the strongest standing, so there is no team
  // to find: fresh runs from floor 1, then, with a run under way this week, that run gone on from where it stands, each
  // as many as half the time allows (all of it with no run under way), on the same seeds. Closed when the game does not
  // start a run now.
  async function btTowerSearch(f, job) {
    const G = NS.Game, base = JSON.stringify({ ...G.S, muted: true }), t0 = Date.now(), under = G.S.tower?.run?.week === f.week;
    let slice = Date.now();
    const series = async (fresh, until) => {
      const rs = [];
      for (let i = 0; i < BT_TOWER_RUNS && (i < BT_TOWER_MIN || Date.now() < until); i++) {
        if (job.stop) throw new Error('stopped');
        const r = btTowerTrial(f, JSON.parse(base), i, fresh);
        job.runs++;
        if (!r) return null;
        rs.push(r);
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      const floors = rs.map((r) => r.floor);
      return { n: rs.length, floor: floors.reduce((s, x) => s + x, 0) / rs.length, lo: Math.min(...floors), hi: Math.max(...floors), from: rs[0].from, left: rs[0].left };
    };
    const fresh = await series(true, t0 + (under ? BT_MS / 2 : BT_MS));
    if (!fresh) return { closed: true, at: Date.now() };
    return { fresh, cont: under ? await series(false, t0 + BT_MS) : null, at: Date.now() };
  }
  // Pokémon out on an expedition are the box's too: the search may pick them, the game fields them once collected
  const btAwayMons = () => { try { return NS.Game.underMons() || []; } catch { return []; } };
  const btAwaySlot = (uid) => (NS.Game.S.under?.slots || []).find((s) => Array.isArray(s?.mons) && s.mons.some((m) => m?.uid === uid)) || null;
  const btMon = (uid) => NS.Game.getMon(uid) || btAwayMons().find((m) => m?.uid === uid) || null;
  // The box for this fight, expeditions included, each with the game's matchup reckoning against its foes (the one its
  // Optimiser sorts by; on average for gyms and leagues), strongest first; of each kind its rules count once, the
  // strongest kept, apart for those out
  async function btPool(f, foes, job) {
    const G = NS.Game, A = NS.Adventure, kind = f.kind === 'elite' || f.kind === 'league' ? G.speciesOf : G.beingOf;
    const away = new Set(btAwayMons()), uids = new Set(), out = [];
    let slice = Date.now();
    for (const m of [...G.allMons(), ...away]) {
      if (job.stop) throw new Error('stopped');
      if (!m || uids.has(m.uid) || !btCan(f, m)) continue;
      uids.add(m.uid);
      let p = {};
      try { p = foes.length === 1 ? A.counterParts(m, foes[0]) : { value: foes.reduce((s, x) => s + (+A.counterParts(m, x).value || 0), 0) / Math.max(1, foes.length) }; } catch {}
      out.push({ mon: m, out: away.has(m), value: +p.value || 0, dot: +p.dot || 0, para: +p.para || 0, legend: !!G.isLegend(m.id) });
      if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
    }
    // Of each kind the strongest in the box and the strongest out, so one out never hides one that can fight now
    const seen = new Set();
    return out.sort((a, b) => b.value - a.value).filter((p) => { const k = kind(p.mon), key = k && k + (p.out ? '|out' : ''); return !key || (!seen.has(key) && !!seen.add(key)); });
  }
  // The best team. The one in place (filled up with the strongest that fit when short of a full one), the game's
  // Optimiser pick, the strongest by matchup and the strongest in the box alone are played on the same runs; then each
  // place in turn takes each of the strongest here, kept when it does better on those runs (more runs once a team wins
  // them all). Of two doing as well, the one with fewer Pokémon out on an expedition, so it can go in now. Last, the
  // team in place and the best are played on 60 runs not used to pick, the chances shown; the best must win more of
  // them to be shown, or, when neither wins any, come closer.
  async function btSearch(f, job) {
    const G = NS.Game, A = NS.Adventure, base = JSON.parse(JSON.stringify(G.S));
    const mons = new Map([...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter(Boolean).map((m) => [m.uid, m]));
    const when = btWhen(f);
    if (Number.isNaN(when)) return { shut: true, at: Date.now() };
    const pool = await btPool(f, btFoes(f), job), size = Math.min(btSize(f), pool.length);
    const now = btTeamNow(f).filter((u) => mons.has(u)), held = btHeld(f).filter((u) => mons.has(u));
    if (!size) return { none: true, at: Date.now() };
    const runs = new Map();
    let slice = Date.now(), spent = 0, played = 0;
    const play = async (team, from, n) => {
      const key = team.join(), rs = runs.get(key) || runs.set(key, []).get(key);
      let state = null;
      for (let i = from; i < from + n; i++) {
        if (rs[i]) continue;
        if (job.stop) throw new Error('stopped');
        state ||= JSON.stringify({ ...base, mons: team.map((u) => { const m = { ...mons.get(u) }; delete m.hp; delete m.status; return m; }), team, road: null, muted: true,
          ...(f.kind === 'candy' ? { eventTeams: { [f.team]: team }, candy: { ...base.candy, run: null, played: null } } : { eventTeams: {} }) });
        const t = Date.now();
        rs[i] = (f.kind === 'candy' ? btCandyTrial : btTrial)(f, JSON.parse(state), i, when);
        spent += Date.now() - t; played++; job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return rs.slice(from, from + n);
    };
    const score = async (team, n) => (await play(team, 0, n)).reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n;
    // Filled up to a full team with the strongest that fit the rules, the given ones first while they fit; with home,
    // none out on an expedition
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u) && btFits(f, [...team, u])) team.push(u);
      return team;
    };
    let opt = [];
    try { opt = A.counterTeam(pool.map((p) => ({ uid: p.mon.uid, value: p.value, dot: p.dot, para: p.para, legend: p.legend })), size, f.kind === 'elite' ? NS.CONFIG.ELITE.LEGENDS : Infinity) || []; } catch {}
    // A team in place short of a full one goes filled up with the strongest that fit, never as it is: a Pokémon more
    // never fights worse, and a few runs' luck must not keep a team half full
    const full = fill(now), starts = [];
    for (const t of [...(full.length > now.length ? [] : [now]), full, fill(opt), fill([]), fill(now, true)]) if (t.length && !starts.some((s) => s.join() === t.join())) starts.push(t);
    let n = f.kind === 'candy' ? BT_CANDY_SCREEN : BT_SCREEN, best = null;
    const better = (team, s) => !best || s > best.s || (s === best.s && outN(team) < outN(best.team));
    for (const team of starts) { const s = await score(team, n); if (better(team, s)) best = { team, s }; }
    while (best.s === 1 && n < 32) { n *= 2; best.s = await score(best.team, n); }
    // As many of the strongest as the time allows, at least 4
    const t0 = Date.now(), k = Math.max(4, Math.min(16, Math.floor(BT_MS / (2 * size * n * Math.max(0.5, spent / Math.max(1, played))))));
    const short = pool.slice(0, k).map((p) => p.mon.uid);
    search: for (let pass = 0; pass < 3 && best.s < 1; pass++) {
      let moved = false;
      for (let i = 0; i < best.team.length; i++) {
        for (const u of short) {
          if (best.team.includes(u)) continue;
          const team = best.team.map((x, j) => (j === i ? u : x));
          if (!btFits(f, team)) continue;
          const s = await score(team, n);
          if (better(team, s)) { best = { team, s }; moved = true; }
          if (best.s === 1 || Date.now() - t0 > BT_MS) break search;
        }
      }
      if (!moved) break;
    }
    // Played on runs not used to pick: the runs won and how close the others come; for the Candy Factory the floor
    // reached on average and at best
    const nf = f.kind === 'candy' ? BT_CANDY_FINAL : BT_FINAL;
    const final = async (team) => {
      const rs = await play(team, 1000, nf);
      return { uids: team, wins: rs.filter((r) => r.win).length, n: nf, prog: rs.reduce((s, r) => s + r.prog, 0) / nf, floor: rs.reduce((s, r) => s + (r.floor || 0), 0) / nf, top: Math.max(0, ...rs.map((r) => r.floor || 0)) };
    };
    // The team in place keeps the team held, as the game shows it, which its rules may cut down
    const cur = now.length ? { ...(await final(now)), held } : null;
    let top = await final(best.team);
    // The best must win more of these runs than the team in place. When neither wins any, the one coming closer is
    // offered all the same, so a fight not won yet is fought at full strength, not with a team half full. The Candy
    // Factory's must reach further on average. A team in place short of a full one is weighed filled up, so what is
    // offered is full: the best, or else the team in place with the strongest that fit added.
    const bar = cur && full.length > now.length ? await final(full) : cur;
    if (bar && !(f.kind === 'candy' ? top.floor > bar.floor : top.wins > bar.wins || (!top.wins && !bar.wins && top.prog > bar.prog))) top = bar;
    return { now: cur, best: top, pool: pool.length, at: Date.now(), when };
  }
  // The Pokéblock boss: the game settles its attack from the day and the team in order (BlocBoss.plan, which its attack
  // plays), so a team is worked out once, exactly. Ranked by how far the boss is taken (bars emptied, then the share of
  // the last one), then fewer out on an expedition, then damage. Each place takes each of the strongest by matchup and
  // the places swap, as the order sets when each strikes and the attack's dice.
  async function btBlocSearch(f, job) {
    const BB = NS.BlocBoss, pool = await btPool(f, btFoes(f), job), size = Math.min(btSize(f), pool.length), now = btTeamNow(f);
    if (!size) return { none: true, at: Date.now() };
    const done = new Map();
    let slice = Date.now();
    const play = async (team) => {
      const key = team.join();
      if (!done.has(key)) {
        if (job.stop) throw new Error('stopped');
        const r = BB.plan(team.map(btMon), f.day);
        done.set(key, { uids: team, step: r.step, pct: r.pct, dmg: r.dmg, items: r.items || {} });
        job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return done.get(key);
    };
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (team) => team.filter((u) => away.has(u)).length;
    const far = (x) => x.step + 1 - x.pct;
    const better = (x, y) => !y || far(x) > far(y) + 1e-9 || (far(x) > far(y) - 1e-9 && (outN(x.uids) < outN(y.uids) || (outN(x.uids) === outN(y.uids) && x.dmg > y.dmg)));
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < size && !team.includes(u)) team.push(u);
      return team;
    };
    let best = null;
    for (const t of [now, fill(now), fill([]), fill(now, true)]) if (t.length) { const x = await play(t); if (better(x, best)) best = x; }
    const t0 = Date.now(), short = pool.slice(0, 24).map((p) => p.mon.uid);
    search: for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      const tries = [];
      for (let i = 0; i < best.uids.length; i++) for (const u of short) tries.push({ i, u });
      for (let i = 0; i < best.uids.length; i++) for (let j = i + 1; j < best.uids.length; j++) tries.push({ i, j });
      for (const m of tries) {
        const t = best.uids;
        if (m.u != null && t.includes(m.u)) continue;
        const x = await play(m.u != null ? t.map((v, k) => (k === m.i ? m.u : v)) : t.map((v, k) => (k === m.i ? t[m.j] : k === m.j ? t[m.i] : v)));
        if (better(x, best)) { best = x; moved = true; }
        if (Date.now() - t0 > BT_MS) break search;
      }
      if (!moved) break;
    }
    const cur = now.length ? await play(now) : null;
    return { now: cur, best: cur && !better(best, cur) ? cur : best, pool: pool.length, at: Date.now() };
  }
  // Today's raids as the game's Raids module lists them (one for each region, or the one drawn for you), each with its
  // boss, today's tries and the Master Ball gauge, and the allies it offers: your friends' pairs first, as the game
  // shows them, from what it has loaded of your friends, then its trainers'. Asked in the game's sandbox on a copy of
  // the save, as the module's getters set their record up in the save and draw a region's trainers the first time; a
  // region whose trainers the game has not drawn in your save yet waits for you to open it there, as trainers drawn on a
  // copy would not be yours. Kept a few seconds, the list being drawn on each refresh.
  let btRaidMemo = null;
  function btRaidDays() {
    const G = NS.Game, RD = NS.Raids, C = NS.CONFIG.RAID, S = G.S, R = S.raids;
    if (!RD?.regions || !C || !(S.adv?.badges?.includes(C.UNLOCK) || R?.ignoreLock)) return [];
    if (btRaidMemo?.S === S && Date.now() - btRaidMemo.at < 5000) return btRaidMemo.list;
    let list = [];
    try {
      list = G.sandbox(JSON.parse(JSON.stringify(S)), () => {
        const date = RD.dateKey(), ready = RD.ready();
        return RD.regions().map((r) => {
          const reg = r.key, boss = ready ? RD.bossOn(reg) ?? null : null, drawn = R?.botsV === 3 && (R.bots?.[reg]?.length || 0) >= C.BOTS;
          return {
            kind: 'raid', key: `raid:${reg}:${date}`, reg, date, boss, team: RD.teamKey(reg), ready: boss != null, drawn,
            done: boss != null && RD.done(reg), tries: RD.tried(reg, date) || 0, pity: RD.pity(reg, date) || 0,
            offers: boss != null && drawn ? RD.offers(reg).map((o) => ({ key: o.key, name: o.name, friend: !!o.friend, mons: o.mons.map((m) => ({ ...m })) })) : [],
          };
        });
      }) || [];
    } catch {}
    btRaidMemo = { S, at: Date.now(), list };
    return list;
  }
  // One raid run in the game's engine, on a copy of the save holding only your two, with the allies picked: the raid
  // started as the game starts it (the picks made into allies, the team healed), and the boss fought until it falls or
  // the team does. The boss's catch rate is put to 0 in the copy and the Master Ball gauge emptied, so the ball the game
  // throws at its fall never holds: nothing is caught, recorded or shared. Won with the boss down, in the turns it took;
  // lost with the team down, the share of the boss's health taken telling how close; null when the game would not start
  // it. The game records each throw and has its Raids page redrawn, which in the sandbox draws the copy: once out, the
  // page is redrawn from the save.
  function btRaidTrial(f, state, seed) {
    const G = NS.Game, A = NS.Adventure;
    let r = null;
    try {
      G.sandbox(state, () => {
        G.setDice(G.awayDice(`cc|${f.key}|${seed}`));
        try {
          const S = G.S, adv = A.ensure();
          Object.assign(adv, { event: null, tower: null, league: null, zone: null, battle: null, pending: null });
          if (S.raids?.pity) delete S.raids.pity[f.reg];
          if (!A.startRaid(f.reg)) return;
          const nodes = adv.nodes;
          r = { win: false, prog: 0, turns: 0 };
          for (let i = 0; i < 5000; i++) {
            for (const n of adv.nodes || []) if (n?.raid) n.rate = 0;
            if (adv.battle) adv.battle.rate = 0;
            const b = adv.battle, ev = A.step() || [], has = (t) => ev.some((e) => e?.type === t);
            if (has('victory')) { r = { win: true, prog: 1, turns: +b?.turn || 0 }; return; }
            if (has('defeat') || has('raidOver') || has('raidDone') || adv.nodes !== nodes) {
              const foes = b?.enemies || [], all = foes.reduce((s, e) => s + (+G.maxHp(e) || 0), 0), left = foes.reduce((s, e) => s + Math.max(0, +e.hp || 0), 0);
              r = { win: false, prog: all ? Math.min(1, Math.max(0, 1 - left / all)) : 0, turns: 0 };
              return;
            }
          }
        } finally { G.setDice(null); }
      });
    } finally { try { NS.Raids.emit(); } catch {} }
    return r;
  }
  // Today's raid: your two and two allies, each a friend's pair or a trainer's as the game offers them. Your two come
  // from the box's strongest by the game's matchup reckoning against the boss, expeditions included, under its team
  // rules; the allies from all it offers. The two in place with the allies picked, and the strongest by matchup with
  // those allies and with the strongest allies, are played on the same runs; then each place, yours and the allies',
  // takes each of the others in turn, kept when it does better: more runs won, then the boss down in fewer turns (each
  // loop of a raid throws one ball, so a faster team throws more), then fewer out on an expedition, then more friends.
  // Last, the team in place and the best are played on 60 runs not used to pick; the best is offered when it wins more
  // of them, or as many in fewer turns.
  async function btRaidSearch(f, job) {
    const G = NS.Game, C = NS.CONFIG.RAID, base = JSON.parse(JSON.stringify(G.S));
    const mons = new Map([...(base.mons || []), ...(base.under?.slots || []).flatMap((s) => (Array.isArray(s?.mons) ? s.mons : []))].filter(Boolean).map((m) => [m.uid, m]));
    const offers = f.offers, mine = C.MINE, two = C.ALLIES, foes = btFoes(f), pool = await btPool(f, foes, job);
    if (pool.length < mine || offers.length < two) return { none: true, at: Date.now() };
    // The allies by their pair's matchup, friends first of two alike
    const ov = new Map(offers.map((o) => [o.key, o.mons.reduce((s, m) => { try { return s + (+NS.Adventure.counterParts(m, foes[0]).value || 0); } catch { return s; } }, 0)]));
    const ranked = [...offers].sort((a, b) => ov.get(b.key) - ov.get(a.key) || b.friend - a.friend).map((o) => o.key), friend = new Set(offers.filter((o) => o.friend).map((o) => o.key));
    const held = btHeld(f).filter((u) => mons.has(u)), picked = [...new Set(base.raids?.pick?.[f.reg] || [])].filter((k) => k && ov.has(k));
    const runs = new Map();
    let slice = Date.now(), spent = 0, played = 0;
    const play = async (t, from, n) => {
      const key = `${t.mine.join()}|${t.allies.join()}`, rs = runs.get(key) || runs.set(key, []).get(key);
      let state = null;
      for (let i = from; i < from + n; i++) {
        if (rs[i]) continue;
        if (job.stop) throw new Error('stopped');
        state ||= JSON.stringify({ ...base, mons: t.mine.map((u) => { const m = { ...mons.get(u) }; delete m.hp; delete m.status; return m; }), team: [...t.mine], road: null, muted: true,
          eventTeams: { [f.team]: [...t.mine] }, raids: { ...base.raids, pick: { ...base.raids?.pick, [f.reg]: [...t.allies] } } });
        const at = Date.now();
        rs[i] = btRaidTrial(f, JSON.parse(state), i);
        if (!rs[i]) throw new Error('the raid would not start');
        spent += Date.now() - at; played++; job.runs++;
        if (Date.now() - slice > 30) { await btYield(); slice = Date.now(); }
      }
      return rs.slice(from, from + n);
    };
    const away = new Set(pool.filter((p) => p.out).map((p) => p.mon.uid)), outN = (t) => t.mine.filter((u) => away.has(u)).length, friends = (t) => t.allies.filter((k) => friend.has(k)).length;
    const score = async (t, n) => {
      const rs = await play(t, 0, n), won = rs.filter((r) => r.win);
      return { ...t, s: rs.reduce((s, r) => s + (r.win ? 1 : r.prog / 2), 0) / n, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : Infinity };
    };
    const better = (x, y) => {
      if (!y) return true;
      if (Math.abs(x.s - y.s) > 1e-9) return x.s > y.s;
      if (x.turns < y.turns * BT_RAID_FASTER) return true;
      if (y.turns < x.turns * BT_RAID_FASTER) return false;
      return outN(x) < outN(y) || (outN(x) === outN(y) && friends(x) > friends(y));
    };
    // Your two filled up with the strongest that fit the rules, the given ones first while they fit (with home, none out
    // on an expedition); the allies with the strongest, the given ones first
    const fill = (start, home = false) => {
      const team = [];
      for (const u of [...start, ...pool.filter((p) => !(home && p.out)).map((p) => p.mon.uid)]) if (team.length < mine && !team.includes(u) && btFits(f, [...team, u])) team.push(u);
      return team;
    };
    const allies = (start) => [...new Set([...start, ...ranked])].slice(0, two);
    const cur = held.length === mine && picked.length === two ? { mine: held, allies: picked } : null, starts = [];
    for (const t of [cur, { mine: fill(held), allies: allies(picked) }, { mine: fill([]), allies: allies(picked) }, { mine: fill([]), allies: allies([]) }, { mine: fill([], true), allies: allies([]) }]) {
      if (t && t.mine.length === mine && t.allies.length === two && !starts.some((s) => s.mine.join() === t.mine.join() && s.allies.join() === t.allies.join())) starts.push(t);
    }
    if (!starts.length) return { none: true, at: Date.now() };
    const n = BT_SCREEN;
    let best = null;
    for (const t of starts) { const x = await score(t, n); if (better(x, best)) best = x; }
    // As many of the strongest as the time allows, at least 4
    const t0 = Date.now(), k = Math.max(4, Math.min(16, Math.floor(BT_MS / (2 * (mine + two) * n * Math.max(0.5, spent / Math.max(1, played))))));
    const short = pool.slice(0, k).map((p) => p.mon.uid);
    search: for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      const tries = [];
      for (let i = 0; i < mine; i++) for (const u of short) tries.push({ i, u });
      for (let j = 0; j < two; j++) for (const a of ranked) tries.push({ j, a });
      for (const m of tries) {
        if (m.u != null ? best.mine.includes(m.u) : best.allies.includes(m.a)) continue;
        const t = m.u != null ? { mine: best.mine.map((x, i) => (i === m.i ? m.u : x)), allies: best.allies } : { mine: best.mine, allies: best.allies.map((x, j) => (j === m.j ? m.a : x)) };
        if (m.u != null && !btFits(f, t.mine)) continue;
        const x = await score(t, n);
        if (better(x, best)) { best = x; moved = true; }
        if (Date.now() - t0 > BT_MS) break search;
      }
      if (!moved) break;
    }
    // Played on runs not used to pick: the runs won, how close the others come, and the turns the boss held
    const final = async (t) => {
      const rs = await play(t, 1000, BT_FINAL), won = rs.filter((r) => r.win);
      return { uids: t.mine, allies: t.allies, wins: won.length, n: BT_FINAL, prog: rs.reduce((s, r) => s + r.prog, 0) / BT_FINAL, turns: won.length ? won.reduce((s, r) => s + r.turns, 0) / won.length : 0 };
    };
    const now = cur ? await final(cur) : null;
    let top = await final(best);
    if (now && !(top.wins > now.wins || (top.wins && top.wins === now.wins && top.turns < now.turns * BT_RAID_FASTER) || (!top.wins && !now.wins && top.prog > now.prog))) top = now;
    // The allies shown as offered when worked out
    const who = new Map(offers.map((o) => [o.key, o]));
    return { now, best: top, pool: pool.length, at: Date.now(), allies: Object.fromEntries([...new Set([...(now?.allies || []), ...top.allies])].map((x) => [x, who.get(x)])) };
  }
  // Arceus, the World Boss, as the game's World Boss module tells it (its state: the phase, the day of the shield and its
  // boost), with today's attacks left and the Pokémon that attacked today read from the save as it stands, as the
  // module's own getters set the day up in the save; shown while its shield can be hit, or Arceus caught
  function btWorldBoss() {
    const WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = NS.Game.S;
    if (!WB?.state || !C || !WB.open()) return null;
    const st = WB.state();
    if (st.phase !== 'shield' && st.phase !== 'capture') return null;
    const wb = S.wb || {}, today = st.phase === 'shield' && wb.ed === st.n && wb.day === st.day;
    return { kind: 'wb', key: `wb:${st.n}:${st.phase === 'shield' ? st.day : 'capture'}`, team: 'wb', st, left: st.phase === 'shield' ? Math.max(0, C.PER_DAY - (today ? +wb.n || 0 : 0)) : 0, used: today ? Object.keys(wb.used || {}) : [] };
  }
  // Arceus's attacks: the game settles each from the team's power alone (WorldBoss.plan, which its attack plays: the
  // longer a team holds the more it deals, and how long it holds grows with its power, up to a cap), so they are worked
  // out exactly, at the middle of the game's ±10% spread. Today's attacks left are planned together, a Pokémon attacking
  // once a day: first as the game picks each attack's team (the strongest by power not resting, one of each Pokémon,
  // none it keeps apart), then Pokémon are swapped between the attacks while the day's damage grows, as past the cap a
  // team's power adds less than it would to another; the strongest attack first. The team in place is the one the game
  // sends: the attack's team as held, or the game's own pick, which it puts in when its page opens with none picked today
  // or with one that attacked today in it.
  async function btWbSearch(f) {
    const G = NS.Game, WB = NS.WorldBoss, C = NS.CONFIG.WORLDBOSS, S = G.S, boost = f.st.boost || 1, used = new Set(f.used);
    const box = (S.mons || []).filter((m) => m && !used.has(m.uid)), pw = new Map(box.map((m) => [m.uid, +WB.power(m) || 0]));
    const sorted = [...box].sort((a, b) => pw.get(b.uid) - pw.get(a.uid));
    const dmg = (t) => (t.length ? WB.plan(t, boost, 0.5).dmg : 0), sum = (ts) => ts.reduce((s, t) => s + dmg(t), 0);
    const ok = (t) => t.every((m, i) => t.slice(0, i).every((x) => G.beingOf(x) !== G.beingOf(m) && !G.teamApart(m, x)));
    const gamePick = (skip) => {
      const beings = new Set(), team = [];
      for (const m of sorted) {
        if (team.length >= C.TEAM) break;
        const b = G.beingOf(m);
        if (skip.has(m.uid) || beings.has(b) || team.some((x) => G.teamApart(m, x))) continue;
        beings.add(b); team.push(m);
      }
      return team;
    };
    const game = [], taken = new Set();
    for (let k = 0; k < f.left; k++) { const t = gamePick(taken); if (!t.length) break; t.forEach((m) => taken.add(m.uid)); game.push(t); }
    if (!game.length) return { none: true, at: Date.now() };
    const plan = game.map((t) => [...t]);
    for (let pass = 0; pass < 50; pass++) {
      let moved = false;
      for (let i = 0; i < plan.length; i++) for (let j = i + 1; j < plan.length; j++) for (let a = 0; a < plan[i].length; a++) for (let b = 0; b < plan[j].length; b++) {
        const ti = plan[i].map((m, x) => (x === a ? plan[j][b] : m)), tj = plan[j].map((m, x) => (x === b ? plan[i][a] : m));
        if (ok(ti) && ok(tj) && dmg(ti) + dmg(tj) > dmg(plan[i]) + dmg(plan[j])) { plan[i] = ti; plan[j] = tj; moved = true; }
      }
      if (!moved) break;
    }
    plan.sort((a, b) => dmg(b) - dmg(a));
    const held = (S.eventTeams?.wb || []).map((u) => G.getMon(u)).filter(Boolean);
    const keeps = S.wb?.pick === `${f.st.n}:${f.st.day}` && held.length > 0 && !held.some((m) => used.has(m.uid));
    const row = (t) => ({ uids: t.map((m) => m.uid), dmg: dmg(t), lo: WB.plan(t, boost, 0).dmg, hi: WB.plan(t, boost, 1).dmg, s: Math.round(WB.duration(t)) });
    return { now: { ...row(keeps ? held : game[0]), game: !keeps }, best: row(plan[0]), later: plan.slice(1).map(row), total: sum(plan), gameTotal: sum(game), at: Date.now() };
  }
  // A fight under way keeps its team, as does a Candy Factory run and a raid being played
  const btBusy = (f) => {
    const adv = ADV();
    return btZone(f) ? adv?.zone?.id === f.id : f.kind === 'league' ? adv?.league?.reg === f.reg : f.kind === 'candy' ? !!NS.Game.S.candy?.run
      : f.kind === 'raid' ? !!adv?.event?.raid && adv.event.reg === f.reg : false;
  };
  // A daily mode waits for the game to load today's, and the Candy Factory for a run under way to end; a raid for its
  // boss and trainers, and none is left once its boss is caught; Arceus for an attack left today
  const btOff = (f) => (f.kind === 'raid' ? !f.ready || !f.drawn || f.done : f.kind === 'wb' ? f.st.phase !== 'shield' || !f.left
    : btDaily(f) && (!f.day || (f.kind === 'candy' && btBusy(f))));
  // Puts the best team in as the game's own team pickers do: the fight's team in place (the main team for a gym), saved;
  // for a raid its allies picked too, and for Arceus today's pick marked made, so the game keeps it rather than putting
  // its own in when its page opens
  function btApply(key) {
    const G = NS.Game, f = btFights().find((x) => x.key === key), r = btRes[key];
    if (!f || !r?.best || btJob || btBusy(f)) return false;
    const uids = r.best.uids;
    if (uids.some((u) => !G.getMon(u) && btAwaySlot(u))) return false;
    if (!uids.every((u) => { const m = G.getMon(u); return m && btCan(f, m); }) || !btFits(f, uids)
      || (f.kind === 'raid' && !r.best.allies.every((k) => f.offers.some((o) => o.key === k)))
      || (f.kind === 'wb' && uids.some((u) => f.used.includes(u)))) { r.stale = true; return false; }
    const list = f.kind === 'gym' ? G.S.team : G.eventTeam(f.team);
    list.splice(0, list.length, ...uids);
    if (f.kind === 'raid') (G.S.raids.pick ||= {})[f.reg] = [...r.best.allies];
    if (f.kind === 'wb') (G.S.wb ||= {}).pick = `${f.st.n}:${f.st.day}`;
    G.save();
    btRaidMemo = null;
    try { NS.App.refresh(); } catch {}
    if (f.kind === 'raid') try { NS.Raids.emit(); } catch {}
    r.now = { ...r.best };
    r.applied = true;
    return true;
  }
  // The search for a fight's kind
  const btSearchOf = (f) => ({ tower: btTowerSearch, bloc: btBlocSearch, raid: btRaidSearch, wb: btWbSearch })[f.kind] || btSearch;
  async function btCompute(key) {
    const f = btFights().find((x) => x.key === key);
    if (btJob || !f || btOff(f)) return null;
    const job = btJob = { key, runs: 0, t0: Date.now(), stop: false };
    const beat = setInterval(() => render(), 500);
    try { btRes[key] = await btSearchOf(f)(f, job); } catch { if (!job.stop) btRes[key] = { failed: true }; }
    finally { clearInterval(beat); btJob = null; render(true); }
    return job;
  }
  // Every fight of a list worked out in turn, as the list showed them; stopping the one under way stops the rest
  async function btComputeAll(keys) {
    if (btJob || btAll || !keys.length) return;
    const all = btAll = { keys, at: 0 };
    try {
      for (; all.at < keys.length; all.at++) if ((await btCompute(keys[all.at]))?.stop) break;
    } finally { btAll = null; render(true); }
  }

  // ---------- Catch watcher ----------
  // The game fires no catch event, so watch the save: a species counts as caught when
  // more of it shows up in the box, or it gets newly registered in the Pokédex.
  let notice = '', noticeAt = 0, toastEl = null, titleBefore = null;
  const catchBase = new Map();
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
    // Caught entries stay queued, so the box is counted once rather than once for each of them
    const counts = new Map();
    for (const mm of S.mons) if (mm) counts.set(mm.id, (counts.get(mm.id) || 0) + 1);
    for (const [k, w] of watch) {
      const now = { n: counts.get(w.id) || 0, dex: regCaught(w.id, w.reg), owned: ownedIn(w.id, w.reg) };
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
    // A switch steering took elsewhere hands over the chapter it goes back to
    const at = homeDue() ? landHome.ch : adv.chapter;
    let ch = null;
    if (qauto) {
      const plan = queuePlan(); if (plan.pick && plan.pick.ch === adv.chapter) ch = adv.chapter;
    } else if (itemAuto) {
      if (itemRoutes(at).length && !itemPaused(at)) ch = at;
    } else if (stepAuto) ch = at;
    else if (auto && !pausedByGuard && picks.size && chapterSpecies(at).some((x) => x.on && picks.has(x.id))) ch = at;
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
  // such warning shows, PokeCatch Tools stops all work immediately, cancels the pending move, restores chapter
  // loops and records seal-pc-off. Only a static notice remains for two to five minutes before reloading to remove
  // the hook. Egg Stargazing reads the same flag. The random UI grace period never permits continued automation.
  // Function declarations hoist: the startup check calls isOff before this section runs.
  function isOff() { try { return localStorage.getItem('seal-pc-off') != null; } catch { return false; } }
  function offNotice() {
    console.warn('[PokeCatch Tools] Off for good after a server tool warning. Remove it in your userscript manager. / ' +
      '收到服务器的违规插件警告后，PokeCatch 工具箱已永久停用，请在脚本管理器里删除它。');
  }
  const warned = () => { try { return !!NS?.Game?.S?.toolWarn || !!document.getElementById('tool-warn'); } catch { return false; } };
  const cleanups = [];   // undo the panel, observers and timers; run newest first
  let off = false;
  function shutDown() {
    if (off) return;
    off = true;
    cancelQueued();
    clearTimeout(berryQueued); clearTimeout(catchQueued);
    auto = qauto = itemAuto = stepAuto = shinyAuto = berryAuto = false;
    landing = null; landHome = null;
    legacyRoamLock = null;
    for (const key of ['auto', 'qauto', 'itemAuto', 'stepAuto', 'shinyAuto', 'berryAuto', 'roamLock', 'landHome']) store.del(key);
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
      notice.textContent = '收到服务器警告，插件已停用，不再自动操作。请在脚本管理器里卸载。提示将在 2–5 分钟后关闭；若 PokeCatch 工具箱正在运行，届时会刷新页面。 / Server warning: helpers disabled, no more automation. Uninstall them in your userscript manager. This notice closes in 2–5 minutes; PokeCatch Tools, if running, will then reload the page.';
      root.append(notice);
    }
    if (!isOff()) {
      const failed = '插件在当前页面已停止，但停用标记未能保存，不会自动刷新。请在脚本管理器里卸载；无法保证刷新后仍停用。 / Helpers stopped in this page, but the off flag could not be saved. No automatic reload. Uninstall them in your userscript manager; staying disabled after a reload cannot be guaranteed.';
      console.warn('[PokeCatch Tools] ' + failed);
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
  const nameDict = {}, formDict = {}, loading = {};
  // A form's label (Forme Totémique) in a language whose pack the game has not loaded: the pack's own string for it, read
  // from its file; none before the game's forms are there
  function formLabelsOf(txt) {
    const want = new Set(), out = {}, re = /"((?:[^"\\]|\\.)*)":"((?:[^"\\]|\\.)*)"/g;
    try { for (const f of NS.FORMS.LIST) if (f.form && !f.plate) want.add(f.form); } catch {}
    if (!want.size) return null;
    let mm;
    while ((mm = re.exec(txt))) { try { const k = JSON.parse(`"${mm[1]}"`); if (want.has(k)) out[k] = JSON.parse(`"${mm[2]}"`); } catch {} }
    return out;
  }
  function loadNames(l) {
    const key = NAME_LANG[l];
    const live = window.I18N_DATA?.[key]?.pokemon;
    if (live) {
      if (!nameDict[l]) { const d = {}; for (const k in live) d[k] = live[k][0]; nameDict[l] = d; }
      formDict[l] ||= window.I18N?.[key];
      return Promise.resolve();
    }
    // Names are kept as the Eggs script keeps them; form labels apart, under this script's own key
    try {
      const c = JSON.parse(localStorage.getItem('eggq-names-' + key) || 'null');
      if (c && Object.keys(c).length > 100) nameDict[l] = c;
      const fl = JSON.parse(localStorage.getItem('cc-formNames-' + key) || 'null');
      if (fl && typeof fl === 'object' && !Array.isArray(fl)) formDict[l] = fl;
    } catch {}
    if (nameDict[l] && formDict[l]) return Promise.resolve();
    if (loading[l]) return loading[l];
    // The game's boot script lists its language files; fetch one only from the game's own origin
    const src = window.LANG_FILES?.[key]?.[0];
    let url = null;
    try { url = typeof src === 'string' ? new URL(src, location.href) : null; } catch {}
    if (!url || url.origin !== location.origin) return Promise.resolve();   // list not on the page yet; a later render tries again
    return (loading[l] = (async () => {
      const txt = await fetch(url.href).then((r) => r.text());
      const fl = formLabelsOf(txt);
      if (fl) { formDict[l] = fl; try { localStorage.setItem('cc-formNames-' + key, JSON.stringify(fl)); } catch {} }
      if (nameDict[l]) return;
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
  // A form as the game names it: a full one by its label alone (Black Kyurem), another as its species and label
  // (Tornadus (Therian Forme)), an Unown by its letter; the label in this language (from its pack, the game's own when
  // loaded), else in the game's. An entry of its own (an event Pokémon) goes by its species.
  function formName(id, d) {
    let f = null, letter = null;
    try { f = NS.FORMS.LIST.find((x) => x.id === id) || null; } catch {}
    if (f) {
      let label = f.plate ? T().typeNames[f.plate] : formDict[lang]?.[f.form];
      if (!label) { try { label = NS.FORMS.label(id); } catch {} }
      label = String(label || f.form || '');
      return f.full ? label : `${d[f.base] || `#${f.base}`} (${label})`;
    }
    try { letter = NS.UNOWN.letterOf(id); } catch {}
    if (letter) return `${d[baseId(id)] || `#${id}`} ${letter}`;
    const num = NS?.Game?.DEX?.[id]?.num;
    return d[Number.isInteger(num) ? num : baseId(id)] || `#${id}`;
  }
  const rawName = (id) => { const d = nameDict[lang]; return d ? d[id] || formName(id, d) : `#${id}`; };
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
  // Fit the trimmed sprite to its box; a pixel icon (data-px) only grows by whole steps, so its pixels stay square
  function paint(img, s) {
    if (!s) { img.style.visibility = 'hidden'; return; }
    const bw = +img.dataset.w || 30, bh = +img.dataset.h || 26, fit = Math.min(bw / s.w, bh / s.h);
    const k = img.dataset.px && fit >= 1 ? Math.floor(fit) : fit;
    img.src = s.url;
    img.style.width = Math.round(s.w * k) + 'px';
    img.style.height = Math.round(s.h * k) + 'px';
  }
  // Paints the sprites drawn anew; one the panel kept from before (see morph) is painted already
  function hydrate(root) {
    root.querySelectorAll('img[data-spr]:not([src])').forEach((img) => {
      const src = img.dataset.spr;
      if (sprites.has(src)) paint(img, sprites.get(src));
      else crop(src).then((s) => paint(img, s));
    });
  }
  const spr = (id, w = 30, h = 26, shiny = false) => (Number.isInteger(+id) && +id > 0 ? `<img data-spr="assets/pokemon/${shiny ? 'shiny/' : ''}${+id}.png" data-w="${w}" data-h="${h}" alt="">` : '');
  // A Pokémon's rank as the game counts it (none, then I to V), from the PC's copy while it is there; and its sprite
  // carrying the rank in a corner as the game's boxes do, with its name, level, rank and anything more on hover
  const RANKS = ['', 'I', 'II', 'III', 'IV', 'V'];
  function rankOf(m) {
    try { return Math.max(0, Math.floor(+NS.Game.rankOf((m?.uid && NS.Game.getMon(m.uid)) || m) || 0)); } catch { return 0; }
  }
  const rankBadge = (r) => (r > 0 ? `<i class="cc-rn">${RANKS[r] || r}</i>` : '');
  function sprRank(m, cls = '', more = '') {
    const r = rankOf(m), tip = [`${rawName(m.id)} Lv.${+m.level || 1}`, r && T().rankTip(RANKS[r] || r), more].filter(Boolean).join(' · ');
    return `<span class="cc-pic${cls ? ` ${cls}` : ''}" title="${esc(tip)}">${spr(m.id, 30, 26, !!m.shiny)}${rankBadge(r)}</span>`;
  }
  // Something done, said with a check: a team applied
  const doneHTML = (text) => `<span class="cc-done">${ico('check')}${text}</span>`;

  // ---------- UI ----------
  // Pixel icons in the style of the game's item sprites: the game's own where it has one (GAME_PX), drawn ones for the
  // rest and for the tabs, which need one size and weight
  const PX = {
    emblem: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAADpKjMlERXy7+uxFRuTlaD8oqafDxr7bW+FFB37Bwqwsr3R09zBHCmCfoonFhcEd9PuAAAAAXRSTlMAQObYZgAAAT5JREFUeNqF0TFLHGEQxvHfvu5pcznFwirg5poUSbGgYGNhoaRJcY19KgOp8hGsAiEhhIC1foRFbESwSWGjIFhYKMcbSBfIGTkJsmbPYu/OkCZTDX/mmXmYh38qAW3QhQDT/dVer9drQ4oQjn53ObnOYi0J0wvw56wZ6wkLVUQjvxxKqm9lRHg2XjpZX3wVaxDaNaadkZJdHfdX0FweBBJhvpoYXCGZGfxqxZSbDvbje9xuSzxZKwutD15kSH6G0CgLLjgEWVBA3uioXQShoLW5ulbGIapgnXVDUKL6/nJvccfYuv5Mf6W5+RfwnN26SzXh+uzRLOSXqc4xbnKPC15XkvrBE0tv351CN/G0g6lzXz6j/JSygTD3Zm4DW6MrVS6OjNmBk69wR3CRwY8DUEj5eDcO9raSjIL1EO9/6h5jeVqLUtesGQAAAABJRU5ErkJggg==',
    dex: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAC3HSscEhv8sLviMTh4EBwFV7Z1dIDe3ev6VVsvIS0wm/f8foT37T3Gw9EVIE+J5RfrAAAAAXRSTlMAQObYZgAAATtJREFUeNplkLFKA0EURc+8nSwxVUCxECLrRrQNCIIgiOQHUohgqiVCCgu1TGd+wF5SBQULxeAnpNYsBItUEkasxCKxUVnJxmKzYaOvmeHMmzP3DfwpBYhDfwa6nY6b7FjJQ7oHQB80kg+NODcA7BkUUtzKVMoA48+DYwR37tRaMAAqU3cQMBnaeABqDAJYhXt7M35FA++3F2sPVIGvMxSry3fZ10p03LONgOwMKpAF+AEhfFncBzWcOiRbhcY4IfWOConBJFps3/fijvAcKAdcR8Bi/uQD24cR8GYPoysBh16UHh0pPL1tBwlp2Cf+RT3BzwHNyTZ11SVwQiNxjm8PuISlmWCBm2tCfeqABpD2AYWbHtQntLbbQmOtt2vk2mwM0YAiVQKeSrQK8GgQRt3p6CMDCsSJQWj4X7+2pVNkH5tR/AAAAABJRU5ErkJggg==',
    map: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAClYTSUzlUkFBPxtX1Cne42eTjem1bPLij96sFdNh702Kd0oYu1bD+wikmKTiaQA1QJAAAAAXRSTlMAQObYZgAAATxJREFUeNqdkb9LAnEYhx+/38sUCyJBQUVC2sI4+EYQFFxDQw2NBUFwEPgXBA4urW1W0BAEB0Hg0NAYGVxrcHXQEBn9AAevtUhM7rDhILSxz/a+vB94eR74T6QamGB+6cPrX8jkI17/jSonByv5hXzHA1Qm05Iv15Lca7qZ9lAlpVreSEOSG744vBuf2PIvJ4veU08jkLAG3wfF3fJi4lwDYqOOb6Oc0v7qLQJ4s9CQAWNkQQOMKXxZdFnJ7sVdIQ3At3FJGFBFABVsNuELaCNg1q9jWieEfYHbhqiFqWvLAAKADQ2AHUDgWFHTMmDbgDgICjFSdh0dCICIrFytVykDztBcrelGZCN1Cl2LqFl4rzVdQeHsiO6x49xYHTckBkoPYT83dCL99KaFM+jj4f6PoN5n+P5vZoJ/mf4BRZhdIj6IetQAAAAASUVORK5CYII=',
    ball: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD8mZkvMDTvJyrx8fOWDBsWERS3ucRCQUglJCpcJi3JyM79/P0gICb3LCyeDhm0gt/qAAAAAXRSTlMAQObYZgAAASlJREFUeNqF0TFLXFEQBeBv7z6ucU3jP5BtAqkeCJayotv7C5LX5KXdLpAmlpbWVrcRW3+CWLsgpDakTFLc3WazsoIvxXtrIAScZpiZMzPncPgnem2qcQ4KiNUprBICVC0srtfih5xzznmvG6jz9nbOOee6A+Tb27bRVBTPFyyOX7+hEF89Gd8zxtkqBZS6GoLqZDFkATZjS2w9v+6Y3q/hftOLP/7u31S2AouxOsGwQnBxbHA06GT1BLGSPk5Sq/1QYOPz0nIg7JiOKGjmTh8MKT6hWE13sXF9BKYpcMWX+Qg8UfB4OZqExxnNHD3x3ffNM8sJ/bL5lQpYjsMOys6GuN8S3+VnElgNQZ9Z6mxoX2ienau/0S+9f9sC+Xow65dmN3f/8/bl+APun1vgbFcezgAAAABJRU5ErkJggg==',
    shiny: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAAD97EM4Fwb9xwH8fQH8+8GDcSP9ogE0Fgb97pHBWQP98HBJLAjDrTMzFQf82CpHUU8OAAAAAXRSTlMAQObYZgAAASRJREFUeNp9kT1Lw1AUhp97zXARCYm/4BKcdEyHTFJRoZvVKdDF0clZEOGCVld/gThYcZDOCg7q6OQitOBwh3QSKgSFIKU4pJHEimd7D+fj/YA/yrUlMAOIufvqxGC5BOTvfQmy/jk54gISdVgjzjsvgMN+F0a7AFxbDahktdawygBvFiTZIl6k211o72xZHEhXngwfHsN1RFy8VXwx33T8qxwZlB9a3JPhjxZ3MzSQ2Jxpqtmb5RwudcFXDVphBAoQAOrg+S6glZqJONU/Bei4FnDA7S2tjSTQwWoE6rYJBIDP+ExLsofHIAhA+CR1jQDU6/Y7+CSxyY9mC3UPgRMXX8jG4BEZCh6QbPjOTdnkC4gqrh9PhXfUqOaSTgfV+y/wSn0DukRLBPDRozsAAAAASUVORK5CYII=',
    slots: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgBAMAAACBVGfHAAAAMFBMVEUAAACUDBb8894hDAv70D7clAvIJzJXUFfgzbPzZGj97Hx7AhC6DhS2GCfzwDH931jlcNIxAAAAAXRSTlMAQObYZgAAAVxJREFUeNplkb9LAnEYhx+/3ytJQqygwaDEXTg8p7AQojYxCJ2vBv+ApqbmpvYa4mhscq9AaqlBuqkh0MSKq4hOSi9B7my4O4r68MILz/uDz8sLfxQBQAPX/AFSrcJhQCSQtScsq3hjASBAjhSgoashUHsFpfXCrQxG5G7UazYeo4mk+wxIsuwfX8UHPfE2tOQIgfSKl1LVPhvSkKqKINo02/TdeNss4GgoALjwkZKomovC19z78ADK9EvdmktE3u2EZ+xtSNeMyE27HYDkQ/QaAfe2XbK7JbsbOgUMMII2AbETww9mfODofujGVjiig44BRt4HT2DAGiTqIIgxBRVIgNcABcar1NaHYwxpAgqDybPT7RplVl8BInIxdICTAYTrtdLznfRyJ91q+8ZEqqI7lYJTESn/L0tHwXFiNgNArjTy5a0AKIwupoOlCz4wc/k6gJI/Dwqa9jv90zfcw36p5q0TswAAAABJRU5ErkJggg==',
    morning: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAsEBP9gUD2XnT8z8P81hz8exT2XUAqDxIrEBMAAAAAAAAAAAAAAAAAAAAAAAAWqX1RAAAAAXRSTlMAQObYZgAAAHJJREFUeNplwaENwkAAAMBrS5MnmCIQnQOLYwIcs6DeNGkdgpB0BaZgBEZAIHB9haAkxeC446dAt7mS4wN5IBJkzRjLUbOQ7RF2WIW2LSs4bdeRwvyV3B9yh2lK72jGkKjkYUgMT7pl3fd9fczON3Dx5wu9DB2tTZwkLwAAAABJRU5ErkJggg==',
    day: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAA4EgD5iAH97in79+f8ygH97Wj1ewH8owH8uwEAAAAAAAAAAAAAAAAAAAAAAACtiUesAAAAAXRSTlMAQObYZgAAAHhJREFUeNo9w7EJAkEQQNE/Mxxs5qwaeCDYwp0VWI2Y2oEYC7ZiDVZgGYLCLiYOJmsiPngA2QH9RWWkISOGdIg/QpDZerI8o7BZcQHN82llm1310IAjlq4LLJ3Q8rzZ8ClV4TU0QOgD0ruq7Iq2+x5wescxgo4I/r7EyhyVPHIZfQAAAABJRU5ErkJggg==',
    night: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD96aYiHBL95x3bu3D6+Or4vwL9+rokHRP13yUAAAAAAAAAAAAAAAAAAAAAAADjmsodAAAAAXRSTlMAQObYZgAAAGtJREFUeNptzbsJwlAYgNHjT8BHd0VLwVdwCZtsoCvoIjddxhBcQ8QtbEQySFAL23zNKT96apq/5TFliHlaQ3z3w7cxVimzW4rCRRymokN9K7I6ZXE+iauHz+ZOVLMsGNgunqOW8Kombd/ZD+YrE0/nVa/HAAAAAElFTkSuQmCC',
    indoor: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADFIzX858AkFBb8nKHbvY5zOCGo2fakVjPsOEoAAAAAAAAAAAAAAAAAAAAAAAAMNqNdAAAAAXRSTlMAQObYZgAAAHZJREFUeNo9wbEKAXEcAOCv3/+ymAxnvtSt/HWyK6vyCMpTeQjewWqQzqzuBcSsTjbfBykjMN+nLEjld/aGxWE0zkIqP1VPWG7b+kuRdpfXveoEbbmp5RTlYDg4jxV9+8TkGHrrlZvABEKikgWNriFcpyfNw98Pf+oZ7Hl0EEoAAAAASUVORK5CYII=',
    rain: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABopOsIGjMpVJhJesLy+v2i1fw2mfshc9B3wPwAAAAAAAAAAAAAAAAAAAAAAACmxhxuAAAAAXRSTlMAQObYZgAAAHRJREFUeNo9xTEKwkAURdE7749gpcEq5WcU0gpxCS4guBRXmsp6ekGHgBAIjFbxNAcgJUCgy9tBcFyYwEj24FxmcX1iYyBqoYfRLWRroX3F2n/LvpCN3DCXTwGQsyZHnAZ5d0OEw2aoDSDv7nIiNW93NfP3A9StHkfdRR5IAAAAAElFTkSuQmCC',
    storm: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAxPWj97AIODRx7i7dGVYX6twImLlWgrNT9+okAAAAAAAAAAAAAAAAAAAAAAAA2eUeLAAAAAXRSTlMAQObYZgAAAHpJREFUeNpNzEEKAQEYQOFv5tc0G4W9FGUtk6SsXMDC1sLKTVzACaycYy6gxhEslAMoErGYjbd5i1cPokAQu2d2E0yv+fkhNem23ulKxMy7XHzyJDrzEr2G9WHrdZQowAmxHwKz/qYeZi7LSoP2917VbTyqbQAp0fTPD8hvFrQqeb5+AAAAAElFTkSuQmCC',
    sun: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD8dwE5EwT93SfcBA798Lj8uAH7UgG+FANVHAMAAAAAAAAAAAAAAAAAAAAAAAD2YpvMAAAAAXRSTlMAQObYZgAAAHpJREFUeNplzS0KAlEUR/Ez//cW4Es2uSqYVIZJZjflCqyuxRW4A42C4MAFi8kPBMvAxSBYPOnXDoAMEMAX2dQwQsRzTBmQqBb36+v9ELFscjgVwzy/THsbaRJeb2WKlgQHT9zWdKcjoH4pK8gwS/XeXHD2bmfwN/31AfIkHr2Co4BHAAAAAElFTkSuQmCC',
    sand: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABBIA3suHCNVjDKjUT83KnwvXb89NOfaDbmrWQAAAAAAAAAAAAAAAAAAAAAAAA2S5RrAAAAAXRSTlMAQObYZgAAAHxJREFUeNpNxTEOAVEQgOF/3ttCOZvNRiXZpd3EGXABdDpX0jmOAyg0Si+iUjGvso2MQiS+5hMQxY0Iw/n0Th+ptxya3gJiqckTLWSZnheriFL62XgNAv7I6xYLDqtTq0SuozTObgXe3Y7xDbBQ2StAJZsZANS77/xG+fcB7AYk4P/EakAAAAAASUVORK5CYII=',
    snow: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABLrPgLFjaY2/zp+/wpXZZGn7tiuPyJ1vxNh68AAAAAAAAAAAAAAAAAAAAAAACjrWIKAAAAAXRSTlMAQObYZgAAAIJJREFUeNpNzTEOwVAcx/Gv37/0GYr3JiNd7I4gZnEKF3CJjuJE3SwSq602MbWRaELCM1h8LvAxIB82ICBfAwKLBhjCV7eIafF+tWF6FXVAowsi0cSvwGL37OMhbYy5XG8zKxPds8ez3SNiRdxtsU7qlsfsVINcUQgAjcPv+vQH/PkCc3wgMAVXowkAAAAASUVORK5CYII=',
    ash: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABhYGsdDg9XLCjpsYaFhI+FSTs4Ghi+vcacWUoAAAAAAAAAAAAAAAAAAAAAAACYUIPlAAAAAXRSTlMAQObYZgAAAGdJREFUeNo9xrENgkAUANDHP02oVHSB84LuYKLDGFqHcSRGoLNzBmqjaEHiq16Csh4llM5DEN3wzRKtd1+PODRNAbHfIpis5sQi5rht5pT6mqk47qbTXYjLSxBazsssfAZ6KpHx9PcDdt8R6wo7IsMAAAAASUVORK5CYII=',
    fog: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADAwcgtLS2WmKTs7PR9f41gYma8vst7fYqQk6AAAAAAAAAAAAAAAAAAAAAAAAAYANmyAAAAAXRSTlMAQObYZgAAAFlJREFUeNpjYCAMGJmcjH+ve8DAwJIqsIfJ6AEDAyODEgPDvwcMDCyKSswGDH8OvGUWZvh27x6r8xlGBgYmBQaGewyMDAzqAQx72J4zMjAwqXOxvrpHhFUMAJHYE25yoXIvAAAAAElFTkSuQmCC',
    blizzard: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAB3ja8dIi/1+v1TY4PA3vsvNktugaTO4/lNXHoAAAAAAAAAAAAAAAAAAAAAAABazFVnAAAAAXRSTlMAQObYZgAAAIFJREFUeNpFwT0KwkAURtH7vhmiAWHSphuDBCsJgqWrEAuxcQluwzW5CTcg1gqiY+EPFmPpOQ7QMNzxQHvOIBivEAhtYLbF0+4oui+ihvW+F72cmySrMUbxVFSXuaFoAbs6cqo+5S2LZgGAkwaPQPly+Sl791OQlt3RLB9QE9GUvx9aLBvxGLcX9gAAAABJRU5ErkJggg==',
    breeze: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAABStjoNKQ/m+q4tayeA0jy42fchVB8rhD+Ouu0AAAAAAAAAAAAAAAAAAAAAAACnP1stAAAAAXRSTlMAQObYZgAAAFdJREFUeNp9xbENggAUBcDjEbUmdFQ/JCa2rMIEjMAYlE7gJGxg3MER3EALa73m+KXy/axBptE9mEa7kHgT2sqreWZRhscqR9Kfbrgeum6DzJetIKX89QH4pwq3t+KmKgAAAABJRU5ErkJggg==',
    gale: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f00OUy83vx5qupjh7fd7PyAsO632/sxNkgAAAAAAAAAAAAAAAAAAAAAAAAmoM5zAAAAAXRSTlMAQObYZgAAAH1JREFUeNplwTEKwjAYgNEvfwI2UpCI2LqoOYVn8QS6GQqCTq7d6tjDeBq3dmkUoSKILm6+Bz8aQPwoCsDiNkYDglcDDajh+/URoArXPQpkuksfFvDl0a4RpO+y5QpjT92smNwxuCS4grMCm2/qw9NQR9omJsI2vcx7F/jzBfi1G53a6VSDAAAAAElFTkSuQmCC',
    time: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAADmjgUnFQ+s1PV2TCXAaAdeOyH4+/yzfDjkzWwAAAAAAAAAAAAAAAAAAAAAAAAYuGWtAAAAAXRSTlMAQObYZgAAAG5JREFUeNo9zTEOAUEUANA3f6dUyNYiSETrCHsZTuUkonEKKjs6layGZi0V7wIvscBFFpuWfckcGz2ZyUFQ+Tya8/Okor4N15egTMuUijRat53McH8XghinGcGSmqDfFiTmXX7fZbFq9LuSfvvfFw3pIOOV7CO2AAAAAElFTkSuQmCC',
    battle: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAD9/f0ZFyK5wda3fkhDR1bhuUpPJR387aZmanoAAAAAAAAAAAAAAAAAAAAAAAD85+kDAAAAAXRSTlMAQObYZgAAAINJREFUeNo1zjEOwVAcx/Fvf68iBpV0MuljNPQKHMEF3MEZnM1sMEv7WolNNS8Sg6R/C58TfODHafkEVjOX2LxHyVj4CIVHQzSvaCHlvrYk35/FuyfaAUFtvgMBrYAUinzxAcextWYyfYhT39VsEWEThtcVp/KSxbLNNCqrMFS33X/BFz0ILFEiWs1YAAAAAElFTkSuQmCC',
    xp: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAppfwBG1RP0fsFX+b9/fyr9fwMbPNe2fwbmfsAAAAAAAAAAAAAAAAAAAAAAABBa/+AAAAAAXRSTlMAQObYZgAAAHRJREFUeNpjYEACTDBCXgHCYAoPgIq8E4IwVD+wMjAwMCsJBjJzGb3kZ/r/5aEC+7H3DCyPhXhXMzAwP2D6o32BgeGfDgMDA4uwsfEUBgZGBiZDtl//zzEwM2hwc/L/YfnAxMAQfe92AgMDAwOTAgODEpITAM1aGD4GilzZAAAAAElFTkSuQmCC',
    money: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAAAwEQD8wQHSbAH986bzoQKUSAD81yz953fyjAEAAAAAAAAAAAAAAAAAAAAAAAAfpXe4AAAAAXRSTlMAQObYZgAAAIdJREFUeNo9wT0OAVEYhtHnvYOIau6EmIb4qzXqCYUF3EQswApswVJsRENhEzImOoVkohIyH51zALwHIpTMUng5fGJFY4PD9Qs+QhoC1O+OABBwHAOsL0R6d9J0Oj5I4ZxZfqscp/lo8txRY6DcYkNa9fY0Ww/RXla2sK1QN7P8WgoU8y35+wGZwyMdKASjiQAAAABJRU5ErkJggg==',
    bag: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQBAMAAADt3eJSAAAAMFBMVEUAAACrXz4mDQl7Qiz72bVCHhPlox7AfU1oNy2bUzcAAAAAAAAAAAAAAAAAAAAAAADNITqPAAAAAXRSTlMAQObYZgAAAINJREFUeNo9wTEOAUEAhtFv/t3YUVnbKDSTiQMQrTOII6jUjuAIbuAYStkDSJQ66wQzopHJZOm8B+A9UICo6kgJDgyIoQ8hOsT0CvsG8QZOG4xGYG11F9hDqnGFOTJb3XI2+MXjtT5/So2b71MJsWsn236AYDmH1ImQL7HtMXig7/j7AemNIbcnuCJTAAAAAElFTkSuQmCC',
  };
  const GAME_PX = { egg: 'assets/items/mystery-egg.png', spark: 'assets/ui/sparkle.svg', mine: 'assets/ui/explorer-kit.png' };
  // The game's icons for a step's kind: its timeline's grass and Pokémon Center, and its icon set's other kinds
  const STEP_PX = { wild: 'assets/ui/tallgrass-icon.png', heal: 'assets/ui/pokecenter.png', item: 'assets/ui/calcium.png', static: 'assets/ui/shiny-charm.png', berry: 'assets/ui/berry-leppa.png', gift: 'assets/items/premier-ball.png' };
  const TABS = [['chapter', 'tabChapter', PX.map], ['queue', 'tabHunt', PX.ball], ['dex', 'tabDex', PX.dex], ['shiny', 'tabShiny', PX.shiny], ['slots', 'tabSlots', PX.slots], ['mine', 'tabMine', GAME_PX.mine], ['battle', 'tabBattle', PX.battle]];
  // Control glyphs: 24-unit line drawings in the text colour
  const SVG = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.4a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9"/><path d="M12 17.3v.1"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
    open: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    ball: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h5.6M14.9 12h5.6"/><circle cx="12" cy="12" r="2.9"/>',
    medal: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4 7 21l5-2.6 5 2.6-1.6-7.6"/>',
  };
  const ico = (k) => `<svg class="cc-ico" viewBox="0 0 24 24" aria-hidden="true">${SVG[k]}</svg>`;
  // A pixel icon trimmed to its art and grown by whole steps into a box (see paint)
  const pxi = (src, box, cls = '', title = '') => `<img class="cc-px${cls ? ' ' + cls : ''}" data-spr="${esc(src)}" data-w="${box}" data-h="${box}" data-px="1" alt=""${title ? ` title="${esc(title)}"` : ''}>`;
  const spark = (dim = false) => `<img class="cc-spark${dim ? ' cc-dim' : ''}" src="${GAME_PX.spark}" alt="">`;
  // Daytime and weather by the game's keys; a key without an icon keeps the game's own symbol
  const condIcon = (k, name, glyph) => (PX[k] ? pxi(PX[k], 16, '', name) : `<span class="cc-glyph" title="${esc(name)}">${esc(glyph || '')}</span>`);
  const condIcons = (keys) => [...keys].map((k) => { const c = cond(k); return condIcon(k, c.name, c.icon); }).join('');
  // A (?) button: its text is the language's help entry, or one passed in that depends on the state
  const helpBtn = (k, text = '') => `<button class="cc-help" type="button" data-help="${k}"${text ? ` data-text="${esc(text)}"` : ''} aria-label="?">${ico('help')}</button>`;
  // The game's own breakpoint: below it, its menu becomes a bar along the bottom
  const PHONE = '(max-width: 640px)';
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:14px;border:1px solid #2c3450;background:linear-gradient(180deg,#1d2335,#131826);cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.45);touch-action:none;user-select:none}
#cc-btn:hover{border-color:#f6c445}
#cc-btn:focus-visible{outline:2px solid #f6c445;outline-offset:2px}
#cc-btn>img{width:32px;height:32px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#56d27a;border:2px solid #0f1320;box-shadow:0 0 8px rgba(86,210,122,.6)}
#cc-panel{--bg:#0e121c;--head:#121726;--card:#161b29;--card2:#1e2436;--line:#262d44;--line2:#363f5f;--text:#eef1f8;--soft:#c9cfe2;--dim:#9aa4bc;--faint:#737e9b;--acc:#f6c445;--ink:#1a1405;--good:#56d27a;--shiny:#ffb648;--bad:#ff7b7b;position:fixed;right:76px;bottom:76px;z-index:99999;width:400px;height:600px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:var(--bg);color:var(--text);border:1px solid var(--line2);border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);font:13px/1.45 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left;text-autospace:normal}
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible,#cc-panel select:focus-visible,#cc-panel input:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel [hidden]{display:none!important}
#cc-panel .cc-ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#cc-panel .cc-px{flex:none}
#cc-panel .cc-spark{width:14px;height:14px;flex:none;vertical-align:-2px}
#cc-panel .cc-spark.cc-dim{opacity:.4;filter:grayscale(.6)}
#cc-panel .cc-glyph{font-size:14px;line-height:1}
#cc-panel .cc-head,#cc-panel .cc-tabs,#cc-panel .cc-qtop,#cc-panel .cc-dextop,#cc-panel .cc-foot{flex:none}
#cc-panel .cc-head{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 10px;background:var(--head);cursor:move;user-select:none;touch-action:none}
#cc-panel .cc-logo{width:24px;height:24px;flex:none}
#cc-panel .cc-title{min-width:0;font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-runchip{display:inline-flex;align-items:center;gap:5px;flex:none;height:24px;padding:0 9px 0 8px;border:1px solid rgba(86,210,122,.35);border-radius:999px;background:rgba(86,210,122,.1);color:var(--good);font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer}
#cc-panel .cc-runchip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--good);box-shadow:0 0 6px rgba(86,210,122,.8)}
#cc-panel .cc-runchip .cc-spark{width:12px;height:12px;vertical-align:0}
#cc-panel .cc-updchip{border-color:rgba(246,196,69,.45);background:rgba(246,196,69,.12);color:var(--acc);cursor:pointer}
#cc-panel .cc-updchip::before{background:var(--acc);box-shadow:0 0 6px rgba(246,196,69,.8)}
#cc-panel .cc-iconbtn{display:grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--dim);cursor:pointer}
#cc-panel .cc-iconbtn:hover,#cc-panel .cc-iconbtn.cc-on{color:var(--text);background:var(--card2)}
#cc-panel .cc-iconbtn .cc-ico{width:18px;height:18px}
#cc-panel .cc-grab{display:none;flex:none;justify-content:center;align-items:center;width:100%;height:16px;padding:0;border:0;background:var(--head);cursor:grab;touch-action:none}
#cc-panel .cc-grab i{width:38px;height:4px;border-radius:2px;background:var(--line2)}
#cc-panel .cc-resize{position:absolute;left:14px;right:14px;bottom:0;height:7px;cursor:ns-resize;touch-action:none;z-index:1}
#cc-panel .cc-resize::after{content:"";position:absolute;left:50%;bottom:2px;width:38px;height:3px;margin-left:-19px;border-radius:2px;background:var(--line2);opacity:0;transition:opacity .15s}
#cc-panel:hover .cc-resize::after{opacity:1}
#cc-panel .cc-tabs{display:grid;grid-template-columns:repeat(${TABS.length},minmax(0,1fr));gap:4px;padding:0 8px 8px;background:var(--head);border-bottom:1px solid var(--line);user-select:none}
#cc-panel .cc-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;height:58px;padding:0;border:0;border-radius:10px;background:none;color:var(--dim);font-size:11.5px;font-weight:600;line-height:1.1;cursor:pointer;transition:background .15s,color .15s}
#cc-panel .cc-tabi{display:grid;place-items:center;width:32px;height:32px;flex:none}
#cc-panel .cc-tabs .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85;transition:filter .15s,opacity .15s}
#cc-panel .cc-tabs button>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-tabs button:hover{color:var(--text);background:rgba(255,255,255,.04)}
#cc-panel .cc-tabs button:hover .cc-px,#cc-panel .cc-tabs button.cc-sel .cc-px{filter:none;opacity:1}
#cc-panel .cc-tabs button.cc-sel{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:var(--line2) transparent;padding:10px 4px 12px 10px;display:flex;flex-direction:column;gap:10px}
#cc-panel .cc-body>*{flex:none}
#cc-panel .cc-sec{padding:12px;background:var(--card);border:1px solid rgba(255,255,255,.04);border-radius:12px}
#cc-panel .cc-label{display:flex;align-items:center;gap:6px;min-height:22px;margin:-2px 0 10px;font-size:12px;font-weight:600;color:var(--dim)}
#cc-panel .cc-label>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-meta{flex:none;font-weight:500;color:var(--faint);white-space:nowrap}
#cc-panel .cc-help{display:inline-grid;place-items:center;flex:none;width:24px;height:24px;margin:-2px -5px -2px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-help:hover,#cc-panel .cc-help.cc-on{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-help .cc-ico{width:15px;height:15px}
#cc-panel .cc-sub{margin-top:6px;font-size:12px;color:var(--dim)}
#cc-panel .cc-note{margin:6px 0 0;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-empty{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;font-size:12.5px;color:var(--dim)}
#cc-panel .cc-dim{color:var(--dim)}
#cc-panel .cc-okc{color:var(--good)}
#cc-panel .cc-warn{color:var(--acc)}
#cc-panel .cc-big{font:44px/.8 "Jersey 10",system-ui;letter-spacing:.5px;color:var(--text)}
#cc-panel .cc-kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:12.5px}
#cc-panel .cc-kv>span{color:var(--dim)}
#cc-panel .cc-kv>b{display:inline-flex;align-items:center;gap:6px;font-weight:600;text-align:right}
#cc-panel .cc-pill{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 8px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--dim);font-size:11px;font-weight:600;line-height:1;white-space:nowrap}
#cc-panel .cc-pill.cc-good{background:rgba(86,210,122,.14);color:var(--good)}
#cc-panel .cc-pill.cc-shiny{background:rgba(255,182,72,.16);color:var(--shiny)}
#cc-panel .cc-pill.cc-gold{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-pill.cc-bad{background:rgba(255,123,123,.14);color:var(--bad)}
#cc-panel .cc-link{display:inline-flex;align-items:center;gap:4px;margin:-4px -6px;padding:4px 6px;border:0;border-radius:6px;background:none;color:var(--acc);font-size:12px;font-weight:600;cursor:pointer}
#cc-panel .cc-link:hover{background:rgba(246,196,69,.1)}
#cc-panel .cc-link .cc-ico{width:14px;height:14px}
#cc-panel .cc-prog{height:6px;border-radius:99px;background:var(--card2);overflow:hidden}
#cc-panel .cc-prog>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-pop,#cc-panel .cc-tip{position:absolute;z-index:5;border:1px solid var(--line2);border-radius:12px;background:#20263a;box-shadow:0 12px 32px rgba(0,0,0,.6)}
#cc-panel .cc-pop{top:46px;right:8px;width:270px;display:flex;flex-direction:column;gap:12px;padding:12px}
#cc-panel .cc-pop>b{font-size:12px;color:var(--dim)}
#cc-panel .cc-poprow{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-poprow>span:last-child{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-tip{max-width:min(300px,calc(100% - 16px));padding:10px 12px;color:var(--soft);font-size:12.5px;line-height:1.55;white-space:pre-line}
#cc-panel .cc-where{display:flex;align-items:center;gap:8px}
#cc-panel .cc-ch{flex:1;min-width:0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-conds{display:inline-flex;align-items:center;gap:4px;flex:none}
#cc-panel .cc-stepn{flex:none;font:24px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-stepn small{font-size:16px;color:var(--faint)}
#cc-panel .cc-route,#cc-panel .cc-ticks{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px}
#cc-panel .cc-route{margin-top:16px}
#cc-panel .cc-n{position:relative;display:flex;align-items:center;justify-content:center;height:22px;border-radius:5px;background:var(--card2);cursor:pointer}
#cc-panel .cc-n.cc-catch{background:#2e375a}
#cc-panel .cc-n.cc-hit{background:rgba(246,196,69,.3);box-shadow:inset 0 0 0 1.5px var(--acc)}
#cc-panel .cc-n.cc-past{opacity:.3}
#cc-panel .cc-n.cc-cur{box-shadow:0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-hit.cc-cur{box-shadow:inset 0 0 0 1.5px var(--acc),0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-end::after{content:"";position:absolute;left:1px;right:1px;bottom:-6px;height:3px;border-radius:2px;background:var(--good)}
#cc-panel .cc-n img.cc-si{width:auto;max-width:100%;height:16px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
#cc-panel .cc-n .cc-si.cc-phx{opacity:.45}
#cc-panel .cc-n .cc-dot{width:6px;height:6px;border-radius:2px;background:var(--faint);opacity:.6}
#cc-panel .cc-n .cc-spark{position:absolute;left:50%;top:-14px;width:12px;height:12px;transform:translateX(-50%);pointer-events:none}
#cc-panel .cc-ticks{margin-top:9px;font:13px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-ticks span{text-align:center}
#cc-panel .cc-sum{margin-top:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-sum b{color:var(--acc);font-weight:600}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px}
#cc-panel .cc-mon{position:relative;height:42px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:10px;background:var(--card2);cursor:pointer;transition:border-color .12s,background .12s}
#cc-panel .cc-mon:hover{border-color:var(--line2)}
#cc-panel .cc-mon>img[data-spr]{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got>img[data-spr]{opacity:.45}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:5px;left:5px;width:6px;height:6px;border-radius:50%;background:var(--good)}
#cc-panel .cc-mon.cc-tgt{border-color:var(--acc);background:rgba(246,196,69,.13)}
#cc-panel .cc-mon.cc-tgt>img[data-spr]{opacity:1}
#cc-panel .cc-badge{position:absolute;top:-6px;right:-6px;display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--acc);color:var(--ink);box-shadow:0 0 0 2px var(--card)}
#cc-panel .cc-badge .cc-ico{width:11px;height:11px;stroke-width:3.2}
#cc-panel .cc-mon .cc-w{position:absolute;right:1px;bottom:1px;display:flex}
#cc-panel .cc-mon .cc-ph{position:absolute;left:3px;bottom:3px;width:12px;height:12px}
#cc-panel .cc-offlabel{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-offlabel::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-off .cc-mon{background:transparent;border:1px dashed var(--line2)}
#cc-panel .cc-foldbtn{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:0;border:0;background:none;color:var(--dim);font-size:12px;font-weight:600;text-align:left;cursor:pointer}
#cc-panel .cc-foldbtn>span:nth-child(2){flex:1}
#cc-panel .cc-foldbtn .cc-ico{width:14px;height:14px;transition:transform .15s}
#cc-panel .cc-foldbtn[aria-expanded="false"] .cc-ico{transform:rotate(-90deg)}
#cc-panel .cc-drops>.cc-label{margin-bottom:0}
#cc-panel .cc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;margin-top:10px}
#cc-panel .cc-tile{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 8px 8px 6px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-tico{display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-tv{display:flex;flex-direction:column;gap:3px;min-width:0}
#cc-panel .cc-tile b{display:flex;align-items:center;gap:3px;font:20px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-tile small{font-size:11px;line-height:1.2;color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-tile small+small{color:var(--dim)}
#cc-panel .cc-items{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:10px;font-size:12px;color:var(--soft);font-variant-numeric:tabular-nums}
#cc-panel .cc-items>span{display:inline-flex;align-items:center}
#cc-panel .cc-drops .cc-link{margin-top:6px}
#cc-panel .cc-qtop{position:relative;padding:8px 8px 0}
#cc-panel .cc-dextop{display:flex;flex-direction:column;gap:6px;padding:8px 8px 0}
#cc-panel .cc-search{width:100%;height:34px;padding:0 12px;background:var(--card);border:1px solid var(--line);border-radius:10px;color:var(--text);font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-search::placeholder{color:var(--faint)}
#cc-panel .cc-search:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-sugs{position:absolute;left:8px;right:8px;top:46px;z-index:4;background:var(--card2);border:1px solid var(--line2);border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.5);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:38px;padding:0 10px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:hover,#cc-panel .cc-sug:focus-visible{background:rgba(255,255,255,.05);outline:none}
#cc-panel .cc-sug .cc-sp{width:28px}
#cc-panel .cc-sug small{display:inline-flex;align-items:center;gap:4px;margin-left:auto;font-size:11px;color:var(--dim)}
#cc-panel .cc-sug small .cc-ico{width:13px;height:13px;color:var(--acc)}
#cc-panel .cc-dexbar{display:flex;align-items:center;gap:6px}
#cc-panel .cc-dexbar .cc-search{flex:1;min-width:0}
#cc-panel .cc-dextop select{flex:1 1 0;width:0;min-width:0;height:34px;padding:0 24px 0 10px;background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239aa4bc' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 8px center/13px 13px;color:var(--text);border:1px solid var(--line);border-radius:10px;font:12.5px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;appearance:none;-webkit-appearance:none;color-scheme:dark;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-dextop select:hover{border-color:var(--line2)}
#cc-panel .cc-dextop select:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-dextop option{background:var(--card);color:var(--text)}
/* Where the browser lets a select's list be styled, it matches the panel instead of the system menu. A phone keeps the
   system picker: there the 16px label of a long option would push the styled select's icon out of its box. */
@media not all and ${PHONE}{@supports (appearance:base-select){
#cc-panel .cc-dextop select,#cc-panel .cc-dextop select::picker(select){appearance:base-select}
#cc-panel .cc-dextop select{display:flex;align-items:center;gap:4px;padding:0 8px 0 10px;background-image:none}
#cc-panel .cc-dextop select::picker-icon{color:var(--faint);transition:rotate .15s}
#cc-panel .cc-dextop select:open::picker-icon{rotate:180deg}
#cc-panel .cc-dextop select::picker(select){margin-top:4px;padding:4px;border:1px solid var(--line2);border-radius:10px;background:var(--card);color:var(--text);box-shadow:0 12px 28px rgba(0,0,0,.5);max-height:min(340px,55vh)}
#cc-panel .cc-dextop option{gap:6px;padding:7px 10px;border-radius:7px;font-size:13px;background:none;cursor:pointer}
#cc-panel .cc-dextop option:hover,#cc-panel .cc-dextop option:focus-visible{background:rgba(246,196,69,.1);outline:none}
#cc-panel .cc-dextop option:checked{color:var(--acc);font-weight:600}
#cc-panel .cc-dextop option::checkmark{color:var(--acc)}
}}
#cc-panel .cc-dexforms{position:relative;display:inline-flex;align-items:center;gap:4px;flex:none;height:34px;padding:0 11px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:12.5px;color:var(--soft);cursor:pointer;white-space:nowrap;user-select:none}
#cc-panel .cc-dexforms:hover{border-color:var(--line2)}
#cc-panel .cc-dexforms:has(input:checked){border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-dexforms:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-dexforms input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}
#cc-panel .cc-dexforms .cc-ico{display:none;width:13px;height:13px}
#cc-panel .cc-dexforms:has(input:checked) .cc-ico{display:block}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
#cc-panel .cc-qi{display:grid;grid-template-columns:22px 36px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:4px 6px 4px 2px;border-radius:10px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-qi.cc-ri{grid-template-columns:36px minmax(0,1fr) auto;padding-left:6px}
#cc-panel .cc-qi.cc-active,#cc-panel .cc-qi.cc-chosen{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-qi.cc-dragging{position:relative;z-index:2;background:var(--card);box-shadow:0 6px 16px rgba(0,0,0,.45)}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px 0 var(--acc)}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px 0 var(--acc)}
#cc-panel .cc-grip{align-self:stretch;display:flex;align-items:center;justify-content:center;color:var(--faint);cursor:grab;user-select:none;touch-action:none}
#cc-panel .cc-grip .cc-ico{stroke-width:3.4}
@media (pointer:coarse){#cc-panel .cc-qi[data-qi]{grid-template-columns:30px 36px minmax(0,1fr) auto}#cc-panel .cc-grip .cc-ico{width:20px;height:20px}#cc-panel .cc-help{width:30px;height:30px}}
#cc-panel .cc-sp{display:flex;align-items:center;justify-content:center}
#cc-panel .cc-sp>.cc-spark{width:18px;height:18px}
#cc-panel .cc-optlist{margin-top:10px}
#cc-panel .cc-label.cc-wrapl>span:first-child{white-space:normal}
#cc-panel .cc-sp img[data-spr],#cc-panel .cc-sug img,#cc-panel .cc-chip img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small{display:block;margin-top:1px;font-size:11.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small.cc-ok{color:var(--good)}
#cc-panel .cc-qn small.cc-hunt{color:var(--acc)}
#cc-panel .cc-qn small.cc-wrap{white-space:normal}
#cc-panel .cc-qn small .cc-ico{width:11px;height:11px;vertical-align:-1px;margin-right:2px}
#cc-panel .cc-qn small .cc-px{vertical-align:-2px;margin-right:2px}
#cc-panel .cc-qn img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
#cc-panel .cc-no{margin-right:4px;font-weight:500;color:var(--faint)}
#cc-panel .cc-own{display:inline-flex;vertical-align:-2px;margin-left:5px;color:var(--good)}
#cc-panel .cc-own .cc-ico{width:14px;height:14px}
#cc-panel .cc-dexrow.cc-open .cc-qn small{display:none}
#cc-panel .cc-qx{display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-qx:hover{color:var(--bad);background:rgba(255,123,123,.1)}
#cc-panel .cc-radd{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 10px;border:1px solid var(--line2);border-radius:9px;background:var(--card);color:var(--text);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s,color .15s,opacity .15s}
#cc-panel .cc-radd:active:not(:disabled){background:var(--card2)}
#cc-panel .cc-radd:hover:not(:disabled){border-color:var(--acc)}
#cc-panel .cc-radd .cc-ico{width:14px;height:14px}
#cc-panel .cc-radd.cc-in{border-color:rgba(246,196,69,.5);color:var(--acc)}
#cc-panel .cc-radd:disabled{opacity:.55;cursor:default}
#cc-panel .cc-radd.cc-pick{min-width:76px}
#cc-panel .cc-dexrow .cc-radd{min-width:80px}
#cc-panel .cc-dexrow{cursor:pointer}
#cc-panel .cc-dexrow:hover,#cc-panel .cc-dexrow.cc-open{border-color:var(--line2)}
#cc-panel .cc-dexmore{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:4px 4px 8px;font-size:12px;color:var(--soft);overflow-wrap:anywhere;cursor:auto}
#cc-panel .cc-dexmore .cc-link{margin:2px 0 0 -6px}
#cc-panel .cc-pages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;font-size:12px;color:var(--dim)}
#cc-panel .cc-pages .cc-radd{width:36px;padding:0}
#cc-panel .cc-count{margin-left:8px;font:22px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-count small{font-size:15px;color:var(--faint)}
#cc-panel .cc-dexsum .cc-label{margin-bottom:8px}
#cc-panel .cc-chips{display:flex;flex-wrap:wrap;gap:6px}
#cc-panel .cc-chip{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 8px 0 4px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--text);font-size:12px;cursor:pointer}
#cc-panel .cc-chip:hover{border-color:var(--acc)}
#cc-panel .cc-chip>.cc-ico{width:13px;height:13px;color:var(--faint)}
#cc-panel .cc-chip.cc-add{padding:0 12px 0 9px;border-style:dashed;color:var(--dim)}
#cc-panel .cc-chip.cc-add.cc-on{border-style:solid;border-color:var(--acc);color:var(--acc)}
#cc-panel .cc-chip-n{display:inline-grid;place-items:center;min-width:16px;height:16px;margin-left:3px;border-radius:8px;background:var(--line2);font-size:10.5px;font-weight:700}
#cc-panel .cc-rk{display:inline-flex;align-items:center;gap:2px;height:16px;margin-right:6px;padding:0 5px 0 3px;border:1px solid rgba(246,196,69,.45);border-radius:8px;color:var(--acc);font-size:10.5px;font-weight:700;line-height:1;vertical-align:-3px}
#cc-panel .cc-rk.cc-rare{padding:0 5px;border-color:rgba(168,85,247,.55);color:#c084fc}
#cc-panel .cc-qn small .cc-rk .cc-ico{width:11px;height:11px;margin:0;vertical-align:0}
#cc-panel .cc-bi{width:16px;height:16px;margin-right:5px;vertical-align:-4px}
#cc-panel .cc-bi.cc-need{opacity:.45;filter:grayscale(1)}
#cc-panel .cc-shown{margin-right:5px}
#cc-panel .cc-shown .cc-spark{width:12px;height:12px;vertical-align:-2px}
#cc-panel .cc-nw{white-space:nowrap}
#cc-panel .cc-seg{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
#cc-panel .cc-seg button{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:7px;background:none;color:var(--dim);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background .12s,color .12s}
#cc-panel .cc-seg button:hover{color:var(--text)}
#cc-panel .cc-seg button.cc-sel{background:var(--acc);color:var(--ink)}
#cc-panel .cc-seg.cc-wide{display:flex}
#cc-panel .cc-seg.cc-wide button{flex:1 1 0;min-width:0}
#cc-panel .cc-seg.cc-turns{flex-wrap:wrap}
#cc-panel .cc-seg.cc-turns button{flex:1 0 auto;padding:0 8px}
#cc-panel .cc-seg.cc-turns .cc-ico{width:13px;height:13px;stroke-width:3}
#cc-panel .cc-seg+.cc-seg{margin-top:6px}
#cc-panel .cc-views button{height:32px}
#cc-panel .cc-foot{display:flex;flex-direction:column;gap:6px;padding:8px 10px 10px;border-top:1px solid var(--line);background:var(--head)}
#cc-panel .cc-modebar{display:flex;align-items:center;gap:8px}
#cc-panel .cc-modebar>b{flex:none;font-size:12px;font-weight:600;color:var(--dim)}
#cc-panel .cc-mode{flex:1;display:grid;grid-template-columns:repeat(5,minmax(0,1fr))}
#cc-panel .cc-mode button{padding:0 4px;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-mode button[data-mode="off"].cc-sel{background:var(--card2);color:var(--text)}
#cc-panel .cc-modebar .cc-help{margin:0}
#cc-panel .cc-steprow{display:flex;align-items:center;gap:6px;padding-left:2px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-num{width:40px;height:28px;padding:0 4px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:8px;color:var(--text);font:18px/1 "Jersey 10",system-ui;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-stat{padding:0 2px;min-height:16px;font-size:11.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-stat.cc-gold{color:var(--acc);font-weight:600}
#cc-panel .cc-tog{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:6px 10px 6px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card2);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
#cc-panel .cc-tog>span:first-child{flex:1;min-width:0}
#cc-panel .cc-tog:hover{border-color:var(--line2)}
#cc-panel .cc-tog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08)}
#cc-panel .cc-tog+.cc-tog,#cc-panel .cc-sub+.cc-tog{margin-top:6px}
#cc-panel .cc-switch{position:relative;width:38px;height:22px;flex:none}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:999px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,box-shadow .15s}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--dim);box-shadow:0 1px 3px rgba(0,0,0,.45);transition:transform .15s,background .15s}
#cc-panel .cc-on .cc-switch i{background:var(--acc);box-shadow:none}
#cc-panel .cc-on .cc-switch i::after{transform:translateX(16px);background:var(--ink)}
#cc-panel .cc-hero{display:flex;align-items:flex-end;flex-wrap:wrap;gap:4px 10px}
#cc-panel .cc-hero>span{padding-bottom:2px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-hero .cc-hb{width:18px;height:18px;margin-right:4px;vertical-align:-4px;image-rendering:pixelated}
#cc-panel .cc-fold{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--faint)}
#cc-panel .cc-fold::before,#cc-panel .cc-fold::after{content:"";flex:1;height:1px;background:repeating-linear-gradient(90deg,var(--line2) 0 4px,transparent 4px 8px)}
#cc-panel .cc-tail{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-picked{display:grid;place-items:center;width:38px;height:34px;border:1px solid rgba(86,210,122,.45);border-radius:8px;background:rgba(86,210,122,.1)}
#cc-panel .cc-missline{margin-top:6px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:5px}
#cc-panel .cc-cell{position:relative;height:38px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-cell img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-cell.cc-shiny{border-color:rgba(255,182,72,.7);background:rgba(255,182,72,.08)}
#cc-panel .cc-cell>.cc-spark{position:absolute;top:2px;right:2px;width:10px;height:10px}
#cc-panel .cc-cell>small{position:absolute;left:4px;bottom:2px;font:11px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-cell.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-cell.cc-top>small{color:var(--acc)}
#cc-panel .cc-cell.cc-stone{border-color:rgba(140,190,255,.5)}
#cc-panel .cc-kv img{vertical-align:middle}
#cc-panel .cc-bar{height:5px;margin-top:6px;border-radius:99px;background:var(--bg);overflow:hidden}
#cc-panel .cc-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-eggno{display:flex;align-items:flex-end;gap:10px;margin-bottom:10px}
#cc-panel .cc-ugs{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid transparent;border-radius:10px;background:var(--card2)}
#cc-panel .cc-ugs+.cc-ugs{margin-top:8px}
#cc-panel .cc-ugs.cc-next{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-ugh{display:flex;align-items:baseline;gap:8px;min-width:0}
#cc-panel .cc-ugh b{flex:none;font-weight:600}
#cc-panel .cc-ugh span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dim)}
#cc-panel .cc-ugh em{flex:none;font-style:normal;font-size:12px;font-weight:600;color:var(--acc)}
#cc-panel .cc-pic{position:relative;display:inline-flex;flex:none}
#cc-panel .cc-rn{position:absolute;right:-2px;bottom:-3px;min-width:13px;padding:0 2px;border-radius:4px;background:rgba(14,18,28,.9);box-shadow:inset 0 0 0 1px rgba(246,196,69,.5);color:var(--acc);font:700 9.5px/13px system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}
#cc-panel .cc-ugsp{display:flex;flex:none;gap:5px}
#cc-panel .cc-ugmems{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
#cc-panel .cc-ugmem{display:flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-ugmem>span:last-child{display:flex;flex-direction:column;min-width:0;line-height:1.3}
#cc-panel .cc-ugmem b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500}
#cc-panel .cc-ugmem small{display:flex;flex-wrap:wrap;gap:0 4px;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugmem em{font-style:normal;color:var(--acc)}
#cc-panel .cc-ugtm{display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:3px 8px;min-width:0}
#cc-panel .cc-ugtm+.cc-ugtm{margin-top:4px}
#cc-panel .cc-ugk{grid-row:span 2;align-self:start;padding-top:6px;font-size:12px;font-weight:600;color:var(--soft)}
#cc-panel .cc-ugpick .cc-ugk,#cc-panel .cc-ugpick .cc-ugd{color:var(--acc)}
#cc-panel .cc-ugnm{min-width:0;font-size:12px;color:var(--soft)}
#cc-panel .cc-ugnm:last-child{grid-column:span 2}
#cc-panel .cc-ugnm i{font-style:normal;white-space:nowrap}
#cc-panel .cc-ugst{justify-self:end;font-size:11px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-ugd{flex:none;justify-self:end;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
#cc-panel .cc-ugout{opacity:.4}
#cc-panel .cc-uglog{grid-template-columns:minmax(0,1fr) auto}
#cc-panel .cc-uglog .cc-ugnm,#cc-panel .cc-uglog .cc-ugst{grid-column:1/-1;justify-self:start}
#cc-panel .cc-uglog+.cc-uglog{margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-ugn{font-size:12px;color:var(--dim)}
#cc-panel .cc-ugy,#cc-panel .cc-ugn.cc-ugy{color:var(--acc)}
#cc-panel .cc-ugl{display:flex;flex:1;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-ugi{display:inline-flex;align-items:center;gap:1px;font-size:11.5px;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugi img{width:22px;height:22px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugi small{font-size:11px;color:var(--soft)}
#cc-panel .cc-ugm{font-size:11.5px;color:var(--dim);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugredo{margin-bottom:8px}
#cc-panel .cc-kv>span small{display:block;font-size:11px;color:var(--faint)}
#cc-panel .cc-ugfrom{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:12px;color:var(--dim)}
#cc-panel .cc-ugfrom .cc-seg{flex:1}
#cc-panel .cc-uga{display:grid;grid-template-columns:46px minmax(0,1fr);align-items:start;gap:8px;padding:8px 0;border-top:1px solid var(--line)}
#cc-panel .cc-ugfrom+.cc-uga,#cc-panel .cc-label+.cc-uga,#cc-panel .cc-ugh+.cc-uga{border-top:0}
#cc-panel .cc-ugw{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px}
#cc-panel .cc-ugsub{margin-top:-4px;font-size:11px;color:var(--faint)}
#cc-panel .cc-ughd{display:flex;align-items:center;gap:6px;min-width:0;min-height:20px}
#cc-panel .cc-ughd b{min-width:0;font-weight:600}
#cc-panel .cc-ughd .cc-pill{height:18px;padding:0 7px}
#cc-panel .cc-ughd .cc-ugd{margin-left:auto}
#cc-panel .cc-ugnow .cc-ughd>b:first-child{color:var(--acc)}
#cc-panel .cc-ugfoot>.cc-ugn{flex:none}
#cc-panel .cc-ugleg{display:flex;align-items:center;gap:4px;color:var(--acc);font-weight:600;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugleg img{width:20px;height:20px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugfoot{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-ugfoot>.cc-radd,#cc-panel .cc-ugfoot>.cc-done{flex:none;margin-left:auto}
#cc-panel .cc-ugfoot>.cc-radd{height:28px}
#cc-panel .cc-ugwait{align-items:center;padding:6px 0;color:var(--dim)}
#cc-panel .cc-ugno{font:20px/1 "Jersey 10",system-ui;color:var(--acc);white-space:nowrap}
#cc-panel .cc-ugno small{margin-left:1px;font:12px system-ui}
#cc-panel .cc-ugno.cc-ugnos{font-size:16px}
#cc-panel .cc-ugwait .cc-ugno{color:var(--dim)}
#cc-panel .cc-ugg{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;font-size:12px;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugt{display:inline-flex;align-items:flex-start;gap:4px;line-height:20px}
#cc-panel .cc-ugt img{flex:none;width:20px;height:20px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugt.cc-ugy{font-weight:600}
#cc-panel .cc-done{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:600;color:var(--good);white-space:nowrap}
#cc-panel .cc-done .cc-ico{width:13px;height:13px}
#cc-panel .cc-bt{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-bt+.cc-bt{margin-top:8px}
#cc-panel .cc-bth{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btname{display:flex;flex:1;flex-direction:column;min-width:0}
#cc-panel .cc-btname b,#cc-panel .cc-btname small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-btname b{font-weight:600}
#cc-panel .cc-btname small{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btg{display:grid;grid-template-columns:max-content minmax(0,1fr) max-content;align-items:center;gap:6px 10px;min-width:0;font-size:12px}
#cc-panel .cc-btk{display:flex;flex-direction:column;line-height:1.25}
#cc-panel .cc-btl{color:var(--dim)}
#cc-panel .cc-btp{font-size:14px;font-variant-numeric:tabular-nums}
#cc-panel .cc-btg .cc-ugsp{flex-wrap:wrap;gap:3px;min-width:0}
#cc-panel .cc-btout{opacity:.45}
#cc-panel .cc-btcut{opacity:.35;filter:grayscale(1)}
#cc-panel .cc-btsep{margin-left:8px}
#cc-panel .cc-bte{justify-self:end}
#cc-panel .cc-seg button[data-busy]::after{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
#cc-panel .cc-seg+.cc-bt{margin-top:8px}
#cc-panel .cc-btc{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btlo{color:var(--bad)}
#cc-panel .cc-bets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-bet{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--card2);font-variant-numeric:tabular-nums}
#cc-panel .cc-bet.cc-poor{opacity:.55}
#cc-panel .cc-bet-h{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:2px}
#cc-panel .cc-bet-h b{font:24px/1 "Jersey 10",system-ui;color:var(--acc)}
#cc-panel .cc-bet-h span{min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:11px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-jack{display:flex;flex-wrap:wrap;align-items:center;gap:5px;white-space:nowrap}
#cc-panel .cc-jack b{margin-left:auto;font:20px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-jack b.cc-okc{color:var(--good)}
#cc-panel .cc-jack b.cc-dim{color:var(--faint)}
#cc-panel .cc-jack small{font-size:10.5px;color:var(--faint)}
#cc-panel .cc-jack i{order:1;flex-basis:100%;margin-top:-3px;font-style:normal;font-size:11px;color:var(--acc)}
#cc-panel .cc-j7{font:18px/1 "Jersey 10",system-ui;color:#ff5d5d;letter-spacing:1px}
#cc-panel .cc-jbar{padding:2px 4px;border-radius:3px;background:#e8ecf8;color:#151a28;font:800 9.5px/1.1 system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-jsm{padding:1px 4px;border:1px solid var(--line2);border-radius:3px;color:var(--soft);font:700 10px/1.1 system-ui,sans-serif}
#cc-panel .cc-jsym{display:inline-flex;align-items:center;gap:1px}
#cc-panel .cc-jsym img{display:block}
#cc-panel .cc-btab .cc-jsym{margin-right:4px;vertical-align:-2px}
#cc-panel .cc-bet-f{margin-top:2px;padding-top:6px;border-top:1px solid var(--line);font-size:11px;color:var(--dim)}
#cc-panel .cc-btab,#cc-panel .cc-btab-cost{display:none}
#cc-panel .cc-btab{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
#cc-panel .cc-btab th,#cc-panel .cc-btab td{padding:6px 3px;text-align:right;white-space:nowrap;border-top:1px solid var(--line);font:18px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-btab thead th{padding:0 3px 6px;border-top:0;font:600 11px/1.1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--dim)}
#cc-panel .cc-btab tbody th{text-align:left;color:var(--acc)}
#cc-panel .cc-btab td.cc-okc{color:var(--good)}
#cc-panel .cc-btab td.cc-dim{color:var(--faint)}
#cc-panel .cc-btab td i{margin-left:3px;font:normal 11px system-ui,sans-serif;color:var(--acc)}
#cc-panel .cc-btab td:last-child{font:12px/1 system-ui,sans-serif;color:var(--dim)}
#cc-panel .cc-btab tr.cc-poor{opacity:.55}
#cc-toast{position:fixed;left:50%;top:18px;z-index:100000;transform:translate(-50%,-12px);opacity:0;pointer-events:none;padding:9px 16px;border-radius:12px;background:#171c2b;border:1px solid #f6c445;color:#eef1f8;font:600 13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.5);transition:opacity .2s,transform .2s}
#cc-toast.cc-show{opacity:1;transform:translate(-50%,0)}
.dexcard .cc-dexadd{display:inline-flex;align-items:center;gap:4px;margin-right:6px;padding:4px 9px;border:1px solid #353e5d;border-radius:8px;background:#1f2538;color:#eef1f8;font:600 12px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
.dexcard .cc-dexadd svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.dexcard .cc-dexadd:hover{border-color:#f6c445}
.dexcard .cc-dexadd.cc-in{border-color:#f6c445;color:#f6c445}
/* Phones: a sheet above the game's bottom bar, half the screen high or tall (.cc-full); tabs show only the open one's name */
@media ${PHONE}{
#cc-btn{right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px))}
#cc-panel{left:8px!important;right:8px!important;top:auto!important;bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:auto;height:46vh;height:46dvh;max-height:calc(100vh - 100px);max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px));border-radius:16px;transition:height .2s ease}
#cc-panel.cc-full{height:calc(100vh - 100px);height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px))}
#cc-panel.cc-drag{transition:none}
#cc-panel .cc-grab{display:flex}
#cc-panel .cc-resize{display:none}
#cc-panel .cc-head{height:38px;cursor:default}
#cc-panel .cc-logo{width:22px;height:22px}
#cc-panel .cc-tabs{display:flex;gap:4px;padding:0 6px 6px}
#cc-panel .cc-tabs button{flex:1 1 0;flex-direction:row;gap:6px;height:44px}
#cc-panel .cc-tabs button>span:last-child{display:none}
#cc-panel .cc-tabs button.cc-sel{flex:2.2 1 0}
#cc-panel .cc-tabs button.cc-sel>span:last-child{display:block;font-size:12.5px}
#cc-panel .cc-qtop{padding:6px 6px 0}
#cc-panel .cc-sugs{left:6px;right:6px;top:44px}
#cc-panel .cc-body{padding:8px 2px 10px 8px;gap:8px}
#cc-panel .cc-sec{padding:10px}
#cc-panel .cc-foot{padding:6px 8px 8px;gap:4px}
#cc-panel .cc-modebar>b{display:none}
#cc-panel .cc-mode button{height:34px}
#cc-panel .cc-pop{top:40px}
#cc-panel .cc-search,#cc-panel .cc-dextop select{font-size:16px}
#cc-panel .cc-bets{display:none}
#cc-panel .cc-btab{display:table}
#cc-panel .cc-btab-cost{display:inline}
#cc-toast{width:max-content;max-width:calc(100vw - 24px)}
.dexcard .dc-head:has(.cc-dexadd){flex-wrap:wrap;row-gap:6px}
}
@media (prefers-reduced-motion:reduce){#cc-panel,#cc-panel *,#cc-toast{transition:none!important}}
`;

  let btn, panel, body, statEl, qtop, sugEl, searchEl;
  let shSearchOpen = false;   // the shiny tab's search, opened by its Add chip
  const els = {};
  const MODES = ['off', 'chapter', 'items', 'steps', 'queue'];
  // A newer release on GitHub: the latest release's tag, asked without cookies or referrer and kept in the store. While
  // Auto update check is on, asked at most every UPDATE_EVERY (a failed ask waits as long); Check now asks at once,
  // whatever the switch, its answer shown until the page reloads. A newer version is told once in a toast, the first
  // time it is seen, and stays in the head's chip, which opens the install link where the userscript manager offers the
  // update.
  const REPO = 'SeaL773/pokecatch-catch-compass', UPDATE_EVERY = 6 * 3600e3;
  const INSTALL_URL = `https://raw.githubusercontent.com/${REPO}/main/pokecatch-catch-compass.user.js`;
  const VER_TAG = /^v?\d{1,4}(\.\d{1,4}){0,3}$/;
  const verParts = (v) => String(v).replace(/^v/i, '').split('.').map(Number);
  function isNewer(tag, cur) {
    const a = verParts(tag), b = verParts(cur);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    return false;
  }
  const updateOf = (v) => (v && Number.isFinite(v.at) && (v.tag === null || (typeof v.tag === 'string' && VER_TAG.test(v.tag))) ? { at: v.at, tag: v.tag } : null);
  let updateCheck = store.get('updateCheck', true) !== false, update = updateOf(store.get('update', null)), updateAsking = false;
  let updateAsked = false, updateFailed = false;   // Check now used on this page, and whether its last ask failed
  const newVersion = () => (update?.tag && (updateCheck || updateAsked) && isNewer(update.tag, VERSION) ? update.tag.replace(/^v/i, '') : null);
  function checkUpdate(now = false) {
    if (updateAsking || (!now && (!updateCheck || (update && Math.abs(Date.now() - update.at) < UPDATE_EVERY)))) return;
    updateAsking = true;
    let ok = false;
    const keep = (tag) => { update = { at: Date.now(), tag }; store.set('update', update); };
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { ok = typeof j?.tag_name === 'string' && VER_TAG.test(j.tag_name); keep(ok ? j.tag_name : update?.tag ?? null); }, () => keep(update?.tag ?? null))
      .finally(() => {
        updateAsking = false;
        if (now) { updateAsked = true; updateFailed = !ok; }
        tellUpdate(now);
        render();
      });
  }
  // The toast: a newer version the first time it is seen; to Check now, its answer whatever it is
  function tellUpdate(now) {
    const t = T(), nv = newVersion();
    if (now && updateFailed) showToast(t.updFail);
    else if (nv && (now || store.get('updateTold', '') !== nv)) { store.set('updateTold', nv); showToast(t.updToast(nv)); }
    else if (now) showToast(t.updUpToDate(VERSION));
  }
  function mountUI(root) {
    if (btn) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    btn = document.createElement('button');
    btn.id = 'cc-btn';
    btn.innerHTML = `<img src="${PX.emblem}" alt="">`;
    panel = document.createElement('div');
    panel.id = 'cc-panel';
    panel.innerHTML = `<button class="cc-grab" type="button" aria-label="resize"><i></i></button>
<div class="cc-head"><img class="cc-logo" src="${PX.emblem}" alt=""><b class="cc-title" data-t="title"></b><span class="cc-gap"></span><button class="cc-runchip" type="button" data-run hidden></button><button class="cc-runchip cc-updchip" type="button" data-upd hidden></button><button class="cc-iconbtn" type="button" data-set>${ico('sliders')}</button><button class="cc-iconbtn" type="button" data-x aria-label="close">${ico('x')}</button></div>
<nav class="cc-tabs">${TABS.map(([k, label, src]) => `<button type="button" data-tab="${k}"><span class="cc-tabi">${pxi(src, 32)}</span><span data-t="${label}"></span></button>`).join('')}</nav>
<div class="cc-qtop" hidden><input class="cc-search" type="search" autocomplete="off"><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off" data-dex-q><label class="cc-dexforms"><input type="checkbox" data-dex-forms>${ico('check')}<span data-t="dexForms"></span></label></div><div class="cc-dexbar"><select data-dex-scope></select><select data-dex-filter></select><select data-dex-type></select></div></div>
<div class="cc-body"></div>
<div class="cc-foot">
  <div class="cc-modebar"><b data-t="autoLabel"></b><div class="cc-seg cc-mode" role="group">${MODES.map((m) => `<button type="button" data-mode="${m}"></button>`).join('')}</div>${helpBtn('auto')}</div>
  <div class="cc-steprow" data-steprow hidden><span data-t="stepAutoA"></span><input class="cc-num" type="number" min="1" max="99" data-stepat><span data-t="stepAutoB"></span></div>
  <div class="cc-stat"></div>
</div>
<div class="cc-pop" data-pop hidden><b data-t="setTitle"></b>
  <div class="cc-poprow"><span data-t="setLang"></span><span class="cc-seg"><button type="button" data-l="zh">中文</button><button type="button" data-l="en">English</button></span></div>
  <div class="cc-poprow"><span data-t="extra"></span><span><input class="cc-num" type="number" min="0" max="20" data-min><span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></span></div>
  <div class="cc-poprow"><span data-t="setUpd"></span><span class="cc-seg"><button type="button" data-updchk="1"></button><button type="button" data-updchk="0"></button></span></div>
  <div class="cc-poprow"><span data-t="setVer"></span><span><span data-ver></span><button type="button" class="cc-link" data-updnow></button></span></div>
  <div class="cc-poprow" data-updrow hidden><span></span><span><a class="cc-link" href="${INSTALL_URL}" target="_blank" rel="noopener" data-t="updGo"></a><a class="cc-link" target="_blank" rel="noopener" data-updnotes data-t="updNotes"></a></span></div>
</div>
<div class="cc-tip" data-tip role="tooltip" hidden></div>
<div class="cc-resize" aria-hidden="true"></div>`;
    root.append(btn, panel);
    hydrate(panel.querySelector('.cc-tabs'));
    cleanups.push(() => { style.remove(); btn.remove(); panel.remove(); toastEl?.remove(); document.querySelectorAll('.dexcard .cc-dexadd').forEach((b) => b.remove()); });
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    els.run = panel.querySelector('[data-run]');
    els.set = panel.querySelector('[data-set]');
    els.upd = panel.querySelector('[data-upd]');
    els.ver = panel.querySelector('[data-ver]');
    els.updRow = panel.querySelector('[data-updrow]');
    els.updNotes = panel.querySelector('[data-updnotes]');
    els.updNow = panel.querySelector('[data-updnow]');
    els.modes = [...panel.querySelectorAll('[data-mode]')];
    els.stepRow = panel.querySelector('[data-steprow]');
    els.stepAt = panel.querySelector('[data-stepat]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.min.value = extraMin;
    els.max.value = extraMax;
    els.stepAt.value = stepAt;
    syncControls();

    // Pin a fixed element at x, y, kept whole inside the page's visible area (the window less its scrollbars) with a
    // margin, so neither edge nor the button's status dot runs past it
    const EDGE = 8;
    const place = (el, x, y) => {
      const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
      const p = { x: Math.max(EDGE, Math.min(vw - el.offsetWidth - EDGE, x)), y: Math.max(EDGE, Math.min(vh - el.offsetHeight - EDGE, y)) };
      Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' });
      return p;
    };
    const keepOnScreen = () => {
      if (panel.style.left && panel.classList.contains('cc-open')) place(panel, parseFloat(panel.style.left) || 0, parseFloat(panel.style.top) || 0);
      if (btn.style.left) place(btn, parseFloat(btn.style.left) || 0, parseFloat(btn.style.top) || 0);
    };
    const toFront = () => { window.__pcZ = (window.__pcZ || 100000) + 1; panel.style.zIndex = window.__pcZ; };
    addEventListener('resize', keepOnScreen);
    cleanups.push(() => removeEventListener('resize', keepOnScreen));
    panel.addEventListener('pointerdown', toFront);
    const setOpen = (on) => { panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront(); render(true); keepOnScreen(); };
    // The button drags too: a press that moves 5px or more moves it instead of opening the panel
    let btnMoved = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = btn.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
      btnMoved = false;
      const move = (ev) => {
        if (!btnMoved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        btnMoved = true;
        place(btn, ev.clientX - dx, ev.clientY - dy);
      };
      const up = () => {
        btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
        if (btnMoved) store.set('btnPos', { x: parseFloat(btn.style.left) || 0, y: parseFloat(btn.style.top) || 0 });
      };
      try { btn.setPointerCapture(e.pointerId); } catch {}
      btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    });
    btn.onclick = () => { if (btnMoved) { btnMoved = false; return; } setOpen(!panel.classList.contains('cc-open')); };
    panel.querySelector('[data-x]').onclick = () => setOpen(false);
    // One popover at a time, the settings or a (?) text; a tap anywhere else or Esc closes it
    const pop = panel.querySelector('[data-pop]'), tip = panel.querySelector('[data-tip]');
    let tipKey = null;
    const closeTip = () => { tip.hidden = true; tipKey = null; panel.querySelectorAll('.cc-help.cc-on').forEach((x) => x.classList.remove('cc-on')); };
    const closePop = () => { pop.hidden = true; els.set.classList.remove('cc-on'); };
    const showTip = (el, key, text) => {
      const same = tipKey === key;
      closePop(); closeTip();
      if (same || !text) return;
      tip.textContent = text; tip.hidden = false; tipKey = key;
      if (el.matches('.cc-help')) el.classList.add('cc-on');
      // Under what was tapped, or above it when that would run past the panel's bottom
      const pr = panel.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = r.bottom - pr.top + 6;
      tip.style.left = Math.max(8, Math.min(pr.width - w - 8, r.left - pr.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (below + h <= pr.height - 8 ? below : Math.max(8, r.top - pr.top - h - 6)) + 'px';
    };
    els.set.onclick = () => { closeTip(); pop.hidden = !pop.hidden; els.set.classList.toggle('cc-on', !pop.hidden); };
    panel.addEventListener('click', (e) => {
      const h = e.target.closest('[data-help]');
      if (h) { showTip(h, 'h:' + h.dataset.help, h.dataset.text || T().help[h.dataset.help]); return; }
      const cell = e.target.closest('.cc-n[title]');
      if (cell) showTip(cell, 'n:' + cell.title, cell.title);
    });
    const outside = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!tip.hidden && !el?.closest('[data-tip], [data-help], .cc-n')) closeTip();
      if (!pop.hidden && !el?.closest('[data-pop], [data-set]')) closePop();
    };
    const onKey = (e) => { if (e.key === 'Escape') { closeTip(); closePop(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    cleanups.push(() => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey); });
    const goTab = (k) => { tab = k; store.set('tab', tab); shSearchOpen = false; closeTip(); body.scrollTop = 0; render(true); };
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => goTab(b.dataset.tab)));
    // The status chip opens what is running: the chapter, the queue, or steering on the shiny tab
    els.run.onclick = () => {
      const m = autoMode();
      if (!m) { shinyView = 'wild'; store.set('shinyView', shinyView); }
      goTab(m === 'queue' ? 'queue' : m ? 'chapter' : 'shiny');
    };
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true); loadNames(lang).then(() => render(true));
    }));
    els.upd.onclick = () => window.open(INSTALL_URL, '_blank', 'noopener');
    els.updNow.onclick = () => { checkUpdate(true); render(); };
    panel.querySelectorAll('[data-updchk]').forEach((b) => (b.onclick = () => {
      updateCheck = b.dataset.updchk === '1'; store.set('updateCheck', updateCheck); checkUpdate(); render(true);
    }));
    els.modes.forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
    els.stepAt.addEventListener('change', () => { setStepAt(els.stepAt.value); els.stepAt.value = stepAt; });
    // setExtra clamps; the inputs show what it kept
    const onExtra = () => { setExtra(els.min.value, els.max.value); els.min.value = extraMin; els.max.value = extraMax; };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);
    const dexInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); dexPage = 0; dexOpen = null; body.scrollTop = 0; render(true); });
    dexInput('[data-dex-scope]', 'change', (el) => { dexScope = el.value; });
    dexInput('[data-dex-filter]', 'change', (el) => { dexFilter = el.value; });
    dexInput('[data-dex-type]', 'change', (el) => { dexType = el.value; });
    dexInput('[data-dex-forms]', 'change', (el) => { dexForms = el.checked; });
    dexInput('[data-dex-q]', 'input', (el) => { dexQuery = el.value; });

    body.addEventListener('click', (e) => {
      const go = e.target.closest('[data-goto]');
      if (go) { goTab(go.dataset.goto); return; }
      const add = e.target.closest('[data-dex-add]');
      if (add) { const id = +add.dataset.dexAdd; if (dexEntries().some((r) => r.add === id)) addToQueue(id); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); dexOpen = null; body.scrollTop = 0; render(true); return; }
      const card = e.target.closest('[data-dex-card]');
      // On a phone the sheet sits over the game's card, so it steps aside for it
      if (card) { if (matchMedia(PHONE).matches) setOpen(false); openDexCard(+card.dataset.dexCard); return; }
      const row = e.target.closest('.cc-dexrow[data-dex-id]');
      if (row && !e.target.closest('button, .cc-dexmore')) { const id = +row.dataset.dexId; dexOpen = dexOpen === id ? null : id; render(true); return; }
      const view = e.target.closest('[data-shview]');
      if (view) { shinyView = oneOf(view.dataset.shview, ['wild', 'eggs'], 'wild'); store.set('shinyView', shinyView); shSearchOpen = false; body.scrollTop = 0; render(true); return; }
      if (e.target.closest('[data-shadd]')) { shSearchOpen = !shSearchOpen; render(true); if (shSearchOpen) searchEl.focus(); return; }
      const shpick = e.target.closest('[data-shpick]');
      if (shpick) { toggleShinyPick(+shpick.dataset.shpick); return; }
      const choose = e.target.closest('[data-shchoose]');
      if (choose) { chooseShiny(+choose.dataset.shchoose, +choose.dataset.shn, (choose.dataset.shdraw || '').split(',').filter(Boolean)); return; }
      const optPage = e.target.closest('[data-shopt-page]');
      if (optPage) { shinyOptPage = Math.max(0, shinyOptPage + +optPage.dataset.shoptPage); render(true); return; }
      const optView = e.target.closest('[data-shopt-view]');
      if (optView) { shinyOptAll = optView.dataset.shoptView === 'all'; store.set('shinyOptAll', shinyOptAll); shinyOptPage = 0; render(true); return; }
      const optN = e.target.closest('[data-shopt-n]');
      if (optN) { shinyOptN = +optN.dataset.shoptN; shinyOptPage = 0; render(true); return; }
      if (e.target.closest('[data-drops-toggle]')) { dropsOpen = !dropsOpen; store.set('dropsOpen', dropsOpen); render(true); return; }
      if (e.target.closest('[data-drops-reset]')) { try { resetDrops(); } catch {} render(true); return; }
      const uga = e.target.closest('[data-ug-apply]');
      if (uga) { ugApply(+uga.dataset.ugApply); render(true); return; }
      const ug = e.target.closest('[data-ug]');
      if (ug) { if (ug.dataset.ug === 'plan') ugFind(); else if (ugJob) ugJob.stop = true; render(true); return; }
      const btx = e.target.closest('[data-bt-all]');
      if (btx) { btComputeAll(btx.dataset.btAll.split(' ').filter(Boolean)); render(true); return; }
      const btc = e.target.closest('[data-bt-calc]');
      if (btc) { btCompute(btc.dataset.btCalc); render(true); return; }
      if (e.target.closest('[data-bt-stop]')) { if (btJob) btJob.stop = true; render(true); return; }
      const bta = e.target.closest('[data-bt-apply]');
      if (bta) { btApply(bta.dataset.btApply); render(true); return; }
      const btv = e.target.closest('[data-bt-view]');
      if (btv) { btView = oneOf(btv.dataset.btView, BT_VIEWS, 'raid'); store.set('btView', btView); render(true); return; }
      const btr = e.target.closest('[data-bt-reg]');
      if (btr) { btReg = btr.dataset.btReg; store.set('btReg', btReg); render(true); return; }
      const ugf = e.target.closest('[data-ug-from]');
      if (ugf) { ugFrom = Math.max(1, +ugf.dataset.ugFrom || 1); store.set('ugFrom', ugFrom); render(true); return; }
      const casino = e.target.closest('[data-casino]');
      if (casino) { casinoView = oneOf(casino.dataset.casino, ['slots', 'pachi'], 'slots'); store.set('casinoView', casinoView); render(true); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'shauto') setShinyAuto(!shinyAuto);
        else if (act.dataset.act === 'shberry') setBerryAuto(!berryAuto);
        else if (act.dataset.act === 'shautopick') setShinyAutoPick(!shinyAutoPick);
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

    const pos = store.get('pos', null);
    if (pos) Object.assign(panel.style, { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' });
    const bpos = store.get('btnPos', null);
    if (bpos) place(btn, +bpos.x || 0, +bpos.y || 0);
    // The head drags the panel, by mouse or touch; on a phone it sizes the sheet instead (below)
    const head = panel.querySelector('.cc-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || matchMedia(PHONE).matches) return;
      const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => place(panel, ev.clientX - dx, ev.clientY - dy);
      const up = () => {
        head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        store.set('pos', { x: r2.left, y: r2.top });
      };
      try { head.setPointerCapture(e.pointerId); } catch {}
      head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    // Heights you set: on a computer the panel's, by its bottom edge; on a phone the sheet's, by its grabber or head.
    // Without one the panel is 520px high and the sheet half the screen; a tap on the grabber switches the sheet to the
    // full height and back.
    const grab = panel.querySelector('.cc-grab'), sizer = panel.querySelector('.cc-resize'), phoneQ = matchMedia(PHONE);
    let sheetFull = !!store.get('sheetFull', false), sheetH = +store.get('sheetH', 0) || 0, panelH = +store.get('panelH', 0) || 0, sheetMoved = false;
    const applyHeight = () => {
      const phone = phoneQ.matches, h = phone ? (sheetFull ? 0 : sheetH) : panelH;
      panel.classList.toggle('cc-full', phone && sheetFull);
      panel.style.height = h ? h + 'px' : '';
    };
    applyHeight();
    phoneQ.addEventListener('change', applyHeight);
    cleanups.push(() => phoneQ.removeEventListener('change', applyHeight));
    sizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || phoneQ.matches) return;
      // Pinned by its top, so the bottom edge follows the pointer
      const r = panel.getBoundingClientRect(), y0 = e.clientY, vh = document.documentElement.clientHeight || innerHeight;
      place(panel, r.left, r.top);
      const move = (ev) => { panel.style.height = Math.max(240, Math.min(vh - r.top - EDGE, r.height + ev.clientY - y0)) + 'px'; };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        panelH = Math.round(r2.height); store.set('panelH', panelH); store.set('pos', { x: r2.left, y: r2.top });
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    grab.onclick = () => { if (sheetMoved) sheetMoved = false; else { sheetFull = !sheetFull; store.set('sheetFull', sheetFull); applyHeight(); } };
    // The sheet stays at the height it is let go at; let go under 150px it closes and keeps the height it had
    const sheetDrag = (e) => {
      const b = e.target.closest('button');
      if (e.button !== 0 || (b && b !== grab) || !phoneQ.matches) return;
      const el = e.currentTarget, y0 = e.clientY, h0 = panel.offsetHeight;
      sheetMoved = false;
      const move = (ev) => {
        if (!sheetMoved && Math.abs(ev.clientY - y0) < 6) return;
        sheetMoved = true;
        panel.classList.add('cc-drag');
        panel.classList.remove('cc-full');
        panel.style.height = Math.max(60, h0 - (ev.clientY - y0)) + 'px';
      };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (!sheetMoved) return;
        const h = panel.offsetHeight;
        if (h < 150) { applyHeight(); setOpen(false); return; }
        sheetFull = false; sheetH = Math.max(180, Math.round(h));
        store.set('sheetFull', false); store.set('sheetH', sheetH);
        applyHeight();
      };
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    grab.addEventListener('pointerdown', sheetDrag);
    head.addEventListener('pointerdown', sheetDrag);
    if (store.get('open', false)) { panel.classList.add('cc-open'); requestAnimationFrame(keepOnScreen); }
    loadNames(lang);
    watchDex();
  }

  // The automatic mode: one at a time, so picking one turns the others off
  function setMode(m) {
    if (!MODES.includes(m)) return;
    const next = { auto: m === 'chapter', itemAuto: m === 'items', stepAuto: m === 'steps', qauto: m === 'queue' };
    if (auto === next.auto && itemAuto === next.itemAuto && stepAuto === next.stepAuto && qauto === next.qauto) return;
    ({ auto, itemAuto, stepAuto, qauto } = next);
    for (const k in next) store.set(k, next[k]);
    cancelQueued(); notice = ''; emptyRuns = 0; pausedByGuard = false; itemEmpty = null; queueEmpty = null; zoneLost.clear();
    syncControls();
    tick(true);
  }
  function syncControls() {
    if (!els.modes) return;
    const m = autoMode() || 'off';
    for (const b of els.modes) { const on = b.dataset.mode === m; b.classList.toggle('cc-sel', on); b.setAttribute('aria-pressed', on); }
    els.stepRow.hidden = m !== 'steps';
    btn.classList.toggle('cc-on', m !== 'off' || shinyAuto);
  }

  // ---------- Queue: drag to reorder ----------
  // By pointer, so a finger works as well as a mouse: a finger drags a row by its grip (the rest of a row scrolls the
  // list), a mouse anywhere on it but its button. The row follows the pointer, a line marks where it goes (by the row
  // nearest the pointer held inside the list, as a finger drifts off its edges), and the list scrolls while the pointer
  // is near its top or bottom.
  let dragging = null;
  function wireDrag() {
    let d = null;
    const unmark = () => body.querySelectorAll('.cc-before,.cc-after').forEach((x) => x.classList.remove('cc-before', 'cc-after'));
    const follow = () => {
      // Within the list: past it the row would stretch what the list scrolls over, and the edge scroll would chase it
      d.li.style.transform = `translateY(${Math.min(d.hi, Math.max(d.lo, d.y - d.y0 + body.scrollTop - d.top0))}px)`;
      unmark();
      const box = body.getBoundingClientRect(), y = Math.min(Math.max(d.y, box.top), box.bottom);
      let best = null, far = Infinity;
      for (const li of body.querySelectorAll('.cc-qi[data-qi]')) {
        if (li === d.li) continue;
        const r = li.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
        if (Math.abs(y - mid) < far) { far = Math.abs(y - mid); best = { li, before: y < mid }; }
      }
      d.over = best && { qi: +best.li.dataset.qi, before: best.before };
      if (best) best.li.classList.add(best.before ? 'cc-before' : 'cc-after');
    };
    const edge = () => {
      if (!d?.on) return;
      const r = body.getBoundingClientRect(), near = Math.min(40, r.height / 6);
      const v = d.y < r.top + near ? -Math.min(10, (r.top + near - d.y) / 3) : d.y > r.bottom - near ? Math.min(10, (d.y - r.bottom + near) / 3) : 0;
      const was = body.scrollTop;
      if (v) body.scrollTop += v;
      if (body.scrollTop !== was) follow();
      d.raf = requestAnimationFrame(edge);
    };
    body.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('.cc-qi[data-qi]');
      if (d || !li || e.button !== 0 || e.target.closest('button') || (e.pointerType !== 'mouse' && !e.target.closest('.cc-grip'))) return;
      if (e.pointerType === 'mouse') e.preventDefault();   // no text selection
      d = { id: e.pointerId, qi: +li.dataset.qi, li, y: e.clientY, y0: e.clientY, top0: body.scrollTop, on: false, over: null, raf: 0 };
    });
    window.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.y = e.clientY;
      if (!d.on) {
        if (Math.abs(d.y - d.y0) < 5) return;
        // A render since the press replaced the row
        d.li = body.querySelector(`.cc-qi[data-qi="${d.qi}"]`) || d.li;
        const ol = d.li.parentElement;
        d.lo = ol.offsetTop - d.li.offsetTop; d.hi = d.lo + ol.offsetHeight - d.li.offsetHeight;
        d.on = true; dragging = d.qi;
        d.li.classList.add('cc-dragging');
        d.raf = requestAnimationFrame(edge);
      }
      follow();
    });
    const drop = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { on, over, qi, li, raf } = d;
      d = null;
      cancelAnimationFrame(raf);
      if (!on) return;
      dragging = null;
      li.classList.remove('cc-dragging'); li.style.transform = ''; unmark();
      if (e.type === 'pointerup' && over && over.qi !== qi && queue[qi] && queue[over.qi]) {
        const moved = queue[qi], target = queue[over.qi], rest = queue.filter((_, i) => i !== qi);
        rest.splice(rest.indexOf(target) + (over.before ? 0 : 1), 0, moved);
        queue = rest;
        saveQueue();
        tick(true);
      } else render(true);
    };
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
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
      // A shiny target is the species' best form; the row names it when that is a lower one
      const label = (id) => {
        if (tab !== 'shiny') return inQueue(id) ? `${ico('check')}${T().dexIn}` : ownedIn(id, queueReg) ? T().dexHeld : inDex(id) ? T().dexApart : NS.Game.S.dex?.[id] ? T().dexLost : '';
        const form = shinyFormId(id);
        return (form !== id ? `→ ${esc(rawName(form))} ` : '') + (shinyPicks.has(form) ? ico('check') : shinyOwned(id) ? T().shOwned : '');
      };
      sugEl.innerHTML = hits.map((id) => `<button class="cc-sug" data-add="${id}"><span class="cc-sp">${spr(id, 26, 22)}</span>${nameOf(id)}<small>${label(id)}</small></button>`).join('');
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
      if (tab === 'shiny') { shSearchOpen = false; toggleShinyPick(shinyFormId(+b.dataset.add)); } else addToQueue(+b.dataset.add);
      searchEl.value = '';
      show();
    });
    document.addEventListener('mousedown', (e) => { if (!qtop.contains(e.target)) sugEl.hidden = true; });
  }
  function addToQueue(id) { enqueue([id]); tick(true); }
  // The game's Pokédex card adds or removes the form the queue hunts for its species
  function toggleQueue(id) {
    const q = queueId(id);
    if (inQueue(q)) queue = queue.filter((e) => e.id !== q); else { addToQueue(id); return; }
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
    const id = +b.dataset.id, ready = !!NS && !!ADV(), inQ = ready && inQueue(queueId(id));
    const state = `${lang}:${inQ}`;
    if (b.dataset.state === state) return;   // identical writes would retrigger the page observer
    b.dataset.state = state;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[inQ ? 'check' : 'plus']}</svg>${inQ ? T().cardIn : T().cardAdd}`;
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
    const t = T(), tgt = targets.has(s.id), got = caughtHere(s.id);
    const w = !s.on && s.when.size ? condIcons(s.when) : '';
    const ph = s.ph ? ` · ${t.phenom} · ${t.phKinds[s.ph] || s.ph} · ${t.rare}` : s.st ? ` · ${t.types.static}` : '';
    const tip = `${rawName(s.id)} · ${got ? t.caught : inDex(s.id) ? t.dexApart : t.uncaught}${ph}${w ? ' · ' + [...s.when].map((k) => cond(k).name).join(' / ') : ''}${tgt ? ' · ' + t.target : ''}`;
    return `<button class="cc-mon${tgt ? ' cc-tgt' : ''}${got ? ' cc-got' : ' cc-new'}" type="button" data-id="${s.id}" title="${esc(tip)}">${spr(s.id, 34, 30)}${phIcon(s.ph, 'cc-ph')}${w ? `<span class="cc-w">${w}</span>` : ''}${tgt ? `<span class="cc-badge">${ico('check')}</span>` : ''}</button>`;
  };

  // What automation follows in the current chapter; with nothing running, the hunt tab shows the queue's targets and
  // the chapter tab its own. The run strip draws against these targets.
  function huntFocus() {
    const mode = autoMode();
    // Item replay marks item steps; the Pokémon grid keeps showing the chapter targets
    if (mode === 'items') return { kind: 'items', targets: picks, active: true };
    if (mode === 'queue' || (!mode && tab === 'queue')) {
      const plan = queuePlan();
      return { kind: 'queue', targets: queueTargetsIn(plan, ADV().chapter), active: mode === 'queue', lead: mode === 'queue' ? plan.pick?.id ?? null : null };
    }
    return { kind: 'chapter', targets: picks, active: mode === 'chapter' };
  }
  function roamAwayText(id) {
    const ch = roamChapter(id);
    return ch == null ? T().roamMoving : T().roamAway(rawName(id), placeName(ch));
  }
  // This chapter's drops so far (see trackDrops), with an hourly rate once ten minutes have passed
  function dropsHTML() {
    const t = T(), g = dropGains();
    if (!g) return '';
    const min = Math.floor(g.ms / 60000);
    const reset = dropsOpen ? `<button class="cc-help" type="button" data-drops-reset title="${esc(t.dropsReset)}" aria-label="${esc(t.dropsReset)}">${ico('reset')}</button>` : '';
    const head = `<div class="cc-label"><button class="cc-foldbtn" type="button" data-drops-toggle aria-expanded="${dropsOpen}">${ico('down')}<span>${t.drops}</span><span class="cc-meta" title="${esc(t.dropsTime)}">${t.shHM(Math.floor(min / 60), min % 60)}</span></button>${reset}${helpBtn('drops')}</div>`;
    if (!dropsOpen) return `<div class="cc-sec cc-drops">${head}</div>`;
    // Amounts from 10,000 shorten to K, M or B so a tile keeps its width; the exact number is the title
    const per = (n) => (g.ms >= 10 * 60000 && n > 0 ? Math.round(n / g.ms * HOUR) : 0);
    const tiles = [
      [pxi(PX.battle, 32), g.battles, t.dropsBattles, per(g.battles)],
      [pxi(PX.ball, 32), g.caught, t.dropsCaught, 0, '', g.shiny ? `<span class="cc-warn" title="${esc(t.dropsShiny(g.shiny))}">${spark()}${num(g.shiny)}</span>` : ''],
      g.hatched ? [pxi(GAME_PX.egg, 32), g.hatched, t.dropsHatched, 0] : null,
      [pxi(PX.xp, 32), g.xp, t.dropsXp, per(g.xp), '+'],
      [pxi(PX.money, 32), g.earned, t.dropsMoney, per(g.earned), '+'],
      g.coinIn ? [pxi(PX.slots, 32), g.coinIn, esc(itemName('coin')), 0, '+'] : null,
    ].filter(Boolean).map(([icon, n, label, r, sign = '', extra = '']) => `<div class="cc-tile"><span class="cc-tico">${icon}</span><span class="cc-tv"><b><span title="${sign}${num(n)}">${sign}${big(n)}</span>${extra}</b><small>${label}</small>${r ? `<small title="${esc(t.dropsRate(num(r)))}">${t.dropsRate(big(r))}</small>` : ''}</span></div>`).join('');
    const items = g.items.map(([id, n]) => `<span title="${esc(`${itemName(id)} ×${num(n)}`)}"><img src="${esc(itemSrc(id))}" width="20" height="20" alt="">×${big(n)}</span>`).join('');
    return `<div class="cc-sec cc-drops">${head}<div class="cc-tiles">${tiles}</div><div class="cc-items" title="${esc(t.dropsItems)}">${pxi(PX.bag, 16)}${items || `<span class="cc-dim">${t.dropsNone}</span>`}</div></div>`;
  }

  // A step shows the game's own icon: the grass, or the phenomenon shaking it (faded on an item step), the Pokémon
  // Center, the gym's badge, and from the same icon set a static encounter's and an item's; a trainer is a dot
  const stepIcon = (n, ph) => {
    if (ph) return phIcon(ph, n.type === 'wild' ? 'cc-si' : 'cc-si cc-phx');
    if (n.type === 'gym') { try { const b = NS.STORY.badgeHtml(n.gym?.badge, 1, 'cc-si'); if (b) return b; } catch {} }
    return STEP_PX[n.type] ? `<img class="cc-si" src="${STEP_PX[n.type]}" alt="">` : '<i class="cc-dot"></i>';
  };

  // The run: where you are, its steps with the targets, the wild shiny and the replay point, and one line on the hunt
  function runCard(species, focus) {
    const t = T(), adv = ADV(), ch = adv.chapter;
    if (special(adv)) return `<div class="cc-sec cc-empty">${t.special}</div>`;
    const { kind, targets, active } = focus;
    const r = runInfo(targets);
    const items = kind === 'items' ? itemRun() : null;
    const roamHere = [...targets].some((id) => isRoamer(id) && roamChapter(id) === ch);
    const targetNow = r.last >= 0 || roamHere || species.some((s) => s.on && targets.has(s.id));
    let conds = '';
    try { const p = NS.DAYTIME.phase(); conds += condIcon(p.key, tr(p.name), p.icon); } catch {}
    const wKey = weatherAt(r.nodes[r.cur], ch);
    let indoor = false;
    try { indoor = !!NS.DAYTIME.indoorNode(r.nodes[r.cur]); } catch {}
    if (wKey) { const w = weatherInfo(wKey); conds += condIcon(w.key, w.name, w.icon); } else if (indoor) conds += condIcon('indoor', t.indoor, '');
    const end = items ? (active && items.last >= 0 ? replayAt(items) : -2) : active && targetNow ? replayAt(r) : -2;
    const sh = shinyStep(adv);
    const cells = r.nodes.map((n, i) => {
      const catchable = CATCH_TYPES.has(n.type) && r.pools[i].some((e) => e.on);
      const hit = items ? n.type === 'item' : r.hits[i].length > 0;
      // A phenomenon shows from the start of the run: wild (bright icon) or an item (faded icon)
      const ph = typeof n.phenom === 'string' && n.phenom ? n.phenom : null;
      const cls = `cc-n${catchable ? ' cc-catch' : ''}${hit ? ' cc-hit' : ''}${i < r.cur ? ' cc-past' : ''}${i === r.cur ? ' cc-cur' : ''}${i === end ? ' cc-end' : ''}`;
      // A free roamer is the node's only encounter, so its label already names any hit
      const roam = n.roamer && roamFree(n.roamer) ? ` · ${t.roamHere} · ${rawName(n.roamer)}` : '';
      const shiny = sh?.i === i ? ` · ${t.shShiny} #${sh.n}` : '';
      const tip = `${i + 1} · ${tr(n.name || '')} · ${t.types[n.type] || n.type}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam && !items ? ' · ' + r.hits[i].map(rawName).join(', ') : ''}${shiny}${i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" title="${esc(tip)}">${stepIcon(n, ph)}${shiny ? spark() : ''}</span>`;
    });
    // Name the species the hunt is about (the queue's current pick, or the only target), so the line reads
    // "Suicune at step 6" even when other targets share the run
    const solo = targets.size === 1 ? [...targets][0] : null;
    const lead = focus.lead ?? solo;
    const leadAt = lead == null ? -1 : r.hits.reduce((a, h, i) => (h.includes(lead) ? i : a), -1);
    let sum;
    if (items) {
      const left = items.last - r.cur;
      sum = !itemRoutes(ch).length ? t.itemNoRoute : items.last < 0 ? t.itemNone : left < 0 ? t.itemDone
        : `<b>${left === 0 ? t.itemHere : t.itemLast(items.last + 1, left)}</b>${end >= r.cur ? `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, r.nodes.length - 1) + 1)}</span>` : ''}`;
    } else if (!targets.size) sum = kind === 'queue' ? t.qNoneHere : tab === 'chapter' ? t.noPicks : t.noTargets;
    else if (!targetNow) sum = solo != null && isRoamer(solo) ? esc(roamAwayText(solo)) : t.noneChapter;
    else if (r.last < 0) sum = solo != null && isRoamer(solo) ? t.roamNotRun(nameOf(solo)) : onlyPhenom(species, targets) ? t.noPhenom : t.noneAhead;
    else if (r.last < r.cur) sum = t.noneAhead;
    else {
      const named = leadAt >= r.cur, at = named ? leadAt : r.last, left = at - r.cur, name = named ? nameOf(lead) : null;
      sum = `<b>${left === 0 ? (name ? t.hereName(name) : t.lastHere) : name ? t.atName(name, at + 1, left) : t.last(at + 1, left)}</b>`;
      if (end >= r.cur) sum += `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, r.nodes.length - 1) + 1)}</span>`;
    }
    // Rows of at most 15 steps, a multiple of 5 each, so a long chapter wraps and every row starts on a labelled step
    const len = r.nodes.length, per = len <= 15 ? Math.max(1, len) : Math.ceil(len / Math.ceil(len / 15) / 5) * 5;
    let route = '';
    for (let a = 0; a < len; a += per) {
      const ticks = cells.slice(a, a + per).map((_, j) => `<span>${j === 0 || (a + j + 1) % 5 === 0 ? a + j + 1 : ''}</span>`).join('');
      route += `<div class="cc-route">${cells.slice(a, a + per).join('')}</div><div class="cc-ticks" aria-hidden="true">${ticks}</div>`;
    }
    return `<div class="cc-sec cc-run"><div class="cc-where"><span class="cc-ch">${esc(chapterName(ch))}</span><span class="cc-conds">${conds}</span><span class="cc-stepn">${r.cur + 1}<small>/${r.nodes.length}</small></span>${helpBtn('route')}</div>
<div class="cc-routes" style="--n:${per}">${route}</div>${sum ? `<div class="cc-sum">${sum}</div>` : ''}</div>`;
  }
  const speciesHere = () => { const adv = ADV(); return special(adv) ? [] : chapterSpecies(adv.chapter); };

  function chapterHTML() {
    const t = T(), species = speciesHere(), focus = huntFocus();
    const card = runCard(species, focus);
    if (special(ADV())) return card;
    if (!species.length) return card + dropsHTML();
    const now = species.filter((s) => s.on), off = species.filter((s) => !s.on), n = species.filter((s) => focus.targets.has(s.id)).length;
    return card + `<div class="cc-sec"><div class="cc-label"><span>${t.secMons}</span>${n ? `<span class="cc-meta">${t.nTargets(n)}</span>` : ''}${helpBtn('mons')}</div>
<div class="cc-mons">${now.map((s) => monCell(s, focus.targets)).join('')}</div>${off.length ? `<div class="cc-offlabel">${t.other}</div><div class="cc-mons cc-off">${off.map((s) => monCell(s, focus.targets)).join('')}</div>` : ''}</div>` + dropsHTML();
  }

  // The hunt tab: the run, the queue to hunt across chapters, and the roaming legendaries to add to it
  function huntHTML() {
    normQueue();
    return runCard(speciesHere(), huntFocus()) + queueCard() + roamCard();
  }
  function queueCard() {
    const t = T(), left = queue.filter((e) => !isDone(e)).length;
    const head = `<div class="cc-label"><span>${t.secQueue}</span>${left ? `<span class="cc-meta">${left}</span>` : ''}${helpBtn('queue')}</div>`;
    // A caught entry stays in the queue unseen, and shows again as pending when that Pokémon is lost
    if (!left) return `<div class="cc-sec">${head}<div class="cc-empty"><span>${queue.length ? t.qCaught : t.qEmpty}</span><button class="cc-link" type="button" data-goto="dex">${ico('plus')}${t.qToDex}</button></div></div>`;
    const plan = queuePlan();
    const pick = qauto ? plan.pick : null;
    const rows = queue.map((e, qi) => {
      if (isDone(e)) return '';
      const id = e.id;
      let line, cls = '', tip = regionName(e.reg);
      if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
      else if (zoneFor(id)) {
        // A legend zone: where it is and what the game says it waits for
        const z = zoneInfo(id), where = zoneName(z.zone);
        if (pick && pick.id === id && pick.reg === e.reg) {
          line = `<small class="cc-hunt">${ico('play')}${esc(where)}</small>`; cls = ' cc-active';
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
          line = `<small class="cc-hunt">${ico('play')}${phIcon(pick.ph)}${esc(where)}</small>`; cls = ' cc-active';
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
            line = `<small>${phIcon(sp.ph)}${condIcons(sp.when)}${esc(where)}${at ? ` · ${esc(at)}` : ''}</small>`;
            tip = next ? t.qNeedAt(need, where, at) : `${t.qNeed(need, where)} · ${t.qNotSoon}`;
          }
        } else if (isRoamer(id) && roamInfo(id).unlocked) { line = `<small>${t.roamMoving}</small>`; tip = t.roamMoving; }
        else { line = '<small>—</small>'; tip = t.qNowhere; }
      }
      return `<li class="cc-qi${cls}" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">${ico('grip')}</span><span class="cc-sp">${spr(id, 32, 30)}</span>
<span class="cc-qn"><b>${nameOf(id)}</b>${line}</span><button class="cc-qx" type="button" data-qdel="${qi}" aria-label="remove">${ico('x')}</button></li>`;
    }).join('');
    return `<div class="cc-sec">${head}<ol class="cc-q">${rows}</ol></div>`;
  }
  // The roaming legendaries still free: where each is, and a button that adds it to the queue, which hunts it
  function roamCard() {
    const t = T(), all = roamList(), list = all.filter((r) => !r.caught);
    const head = `<div class="cc-label"><span>${t.secRoam}</span>${helpBtn('roam')}</div>`;
    if (!list.length) return `<div class="cc-sec">${head}<div class="cc-empty">${all.length ? t.roamAllCaught : t.roamNone}</div></div>`;
    const now = gameNow();
    const hunting = qauto ? queuePlan().pick?.id : null;
    const rows = list.map((r) => {
      const queued = inQueue(r.id), active = hunting === r.id;
      const line = !r.at || r.at.until <= now || !Number.isInteger(r.at.ch) ? t.roamMoving
        : t.roamAt(placeName(r.at.ch), Math.max(1, Math.ceil((r.at.until - now) / 60000)));
      return `<li class="cc-qi cc-ri${active ? ' cc-active' : ''}"><span class="cc-sp">${spr(r.id, 32, 30)}</span><span class="cc-qn"><b>${nameOf(r.id)}</b><small${active ? ' class="cc-hunt"' : ''}>${active ? ico('play') : ''}${esc(line)}</small></span><button class="cc-radd${queued ? ' cc-in' : ''}" type="button" data-rq="${r.id}">${ico(queued ? 'check' : 'plus')}<span>${queued ? t.dexIn : t.dexAdd}</span></button></li>`;
    }).join('');
    return `<div class="cc-sec">${head}<ol class="cc-q">${rows}</ol></div>`;
  }

  function dexControls() {
    const t = T(), regions = (NS?.STORY?.REGIONS || []).filter((r) => Array.isArray(r.dex));
    if (!['national', 'current', 'open', ...regions.map((r) => r.key)].includes(dexScope)) dexScope = 'national';
    const types = Object.keys(NS?.TYPES || t.typeNames);
    if (dexType !== 'all' && !types.includes(dexType)) dexType = 'all';
    setOptions(panel.querySelector('[data-dex-scope]'), [['national', t.dexNational], ['current', t.dexCurrent], ['open', t.dexOpen],
      ...regions.map((r) => [r.key, regionName(r.key) + (ADV() && regionOpen(r.key) ? '' : ` · ${t.dexLocked}`)])], dexScope, t.dexScope);
    setOptions(panel.querySelector('[data-dex-filter]'), [['all', t.dexAll], ['missing', t.dexMissing], ['owned', t.dexHeld], ['lost', t.dexLost], ['never', t.dexNever]], dexFilter, t.dexFilter);
    setOptions(panel.querySelector('[data-dex-type]'), [['all', t.dexAllTypes], ...types.map((k) => [k, t.typeNames[k] || k])], dexType, t.dexType);
    const q = panel.querySelector('[data-dex-q]'), forms = panel.querySelector('[data-dex-forms]');
    q.placeholder = t.dexSearch;
    if (document.activeElement !== q && q.value !== dexQuery) q.value = dexQuery;
    forms.checked = dexForms;
    forms.parentElement.title = t.dexFormsTip;
  }
  function setOptions(el, list, value, label) {
    const html = list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if (el.innerHTML !== html) el.innerHTML = html;
    el.value = value;
    el.setAttribute('aria-label', label);
  }
  const spotText = (s) => spotWhere(s) + (s.on ? '' : ` · ${s.req ? reqText(s.req) : [...s.when].map((k) => cond(k).name).join(' / ') || T().dexWait}`) + rateText(s);
  // A row's source in one line: the lower form to evolve, its roaming or legend zone state, its best spot or another method
  function dexSourceText(r) {
    const t = T();
    if (r.plan) { const own = ownedLower(r.id, r.reg); return t.dexVia(rawName(r.plan.from), evolveHow(r.plan.steps), own != null ? rawName(own) : ''); }
    if (r.roamerCaught) return t.dexRoamDone;
    if (r.zone) return `${t.dexZone(zoneName(r.zone.zone))} · ${zoneStateText(r.zone, r.id)}`;
    if (r.spot) return spotText(r.spot);
    if (r.huntable) return t.roamMoving;
    return howText(howOf(r.id));
  }
  // Every source of an opened row: its lower form, roaming or zone line, each spot of every opened region by rate, then
  // each other method
  function dexMore(r) {
    const lines = [], roam = isRoamer(r.id);
    if (r.plan || r.roamerCaught || r.zone || roam) lines.push(dexSourceText(r));
    if (!roam) {
      const spots = [];
      for (const { key } of NS.STORY.REGIONS || []) if (key && regionOpen(key)) spots.push(...(spotIndex(key).get(r.id) || []));
      lines.push(...spots.sort((a, b) => spotRate(b) - spotRate(a) || shownRate(b) - shownRate(a)).map(spotText));
    }
    lines.push(...howOf(r.id).map((h) => howText([h])));
    return lines.length ? [...new Set(lines)] : [T().dexNoRoute];
  }
  // The game's own Pokédex card, stepping through the rows listed here; it only shows
  function openDexCard(id) {
    const list = dexList().map((r) => r.id);
    Promise.resolve().then(() => NS.Screens?.pokedex?.openCard?.(id, list.includes(id) ? list : [id])).catch(() => {});
  }
  const DEX_PAGE = 30;
  function dexRowHTML(r) {
    const t = T(), open = dexOpen === r.id;
    const add = r.add != null ? `<button class="cc-radd${r.queued ? ' cc-in' : ''}" type="button" data-dex-add="${r.add}"${r.queued ? ' disabled' : ''}>${ico(r.queued ? 'check' : 'plus')}<span>${r.queued ? t.dexIn : r.plan ? t.dexAddBase : t.dexAdd}</span></button>` : '';
    const more = open ? `<div class="cc-dexmore">${dexMore(r).map((s) => `<span>${esc(s)}</span>`).join('')}<button class="cc-link" type="button" data-dex-card="${r.id}">${ico('open')}${t.dexCard}</button></div>` : '';
    const mark = r.owned ? `<span class="cc-own" title="${esc(t.dexHeld)}">${ico('ball')}</span>` : r.apart ? ` <span class="cc-pill">${t.dexApart}</span>` : r.lost ? ` <span class="cc-pill">${t.dexLost}</span>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-dex-id="${r.id}" aria-expanded="${open}"><span class="cc-sp">${spr(r.id, 32, 30)}</span><span class="cc-qn"><b><span class="cc-no">#${dexBase(r.mon)}</span>${nameOf(r.mon.id)}${mark}</b><small>${esc(dexSourceText(r))}</small></span>${add}${more}</li>`;
  }
  function dexHTML() {
    const t = T(), rows = dexList(), pages = Math.max(1, Math.ceil(rows.length / DEX_PAGE));
    dexPage = Math.min(dexPage, pages - 1);
    const page = rows.slice(dexPage * DEX_PAGE, (dexPage + 1) * DEX_PAGE);
    // Sources take a lookup each, so only this page's rows get theirs
    for (const r of page) Object.assign(r, dexSource(r.id, r.owned));
    const scope = dexSpecies(), own = scope.filter((m) => ownedIn(m.id, queueReg)).length, pct = scope.length ? own / scope.length * 100 : 0;
    const pager = pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" data-dex-page="-1"${dexPage ? '' : ' disabled'} aria-label="${t.dexPrev}">${ico('left')}</button><span>${t.dexPage(dexPage + 1, pages)}</span><button class="cc-radd" type="button" data-dex-page="1"${dexPage < pages - 1 ? '' : ' disabled'} aria-label="${t.dexNext}">${ico('right')}</button></div>` : '';
    return `<div class="cc-sec cc-dexsum"><div class="cc-label"><span>${t.dexOwned}<b class="cc-count">${num(own)}<small>/${num(scope.length)}</small></b></span><span class="cc-meta">${t.dexListed(num(rows.length))}</span>${helpBtn('dex')}</div><div class="cc-prog"><i style="width:${pct.toFixed(1)}%"></i></div></div>
<div class="cc-sec"><ol class="cc-q">${page.map(dexRowHTML).join('')}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pager}</div>`;
  }

  // The shiny tab: wild shinies, or eggs
  function shinyTabHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['wild', t.shinyWild], ['eggs', t.shinyEggs]].map(([k, l]) => `<button type="button" data-shview="${k}"${k === shinyView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    return seg + (shinyView === 'eggs' ? eggHTML() : shinyHTML());
  }

  // The next wild shiny: how many wild battles away and where on this run; steering and its berries; the targets; the
  // shinies ahead with the ordinary battles between them folded; and what the next one can be wherever steering can
  // still put it. In an event, league, tower or legend zone its battles take no number, and the rest still holds.
  function shinyHTML() {
    const t = T(), adv = ADV();
    try { normShinyPicks(); } catch {}
    let f = null;
    try { f = shinyForecast(); } catch {}
    if (!f || !(f.base > 0)) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const sub = (s, cls = '') => `<div class="cc-sub${cls}">${s}</div>`;
    const hm = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return t.shHM(Math.floor(m / 60), m % 60); };
    const pace = pacePerHour(), n = f.now;
    // The count names the shiny steering and the lists plan for: with a shiny berry eaten for it, the first battle only
    // the berry makes shiny when that comes first, with the next one that needs no berry under it
    let aim = null;
    try { aim = landNext(); } catch {}
    const bn = aim?.berry ? aim.n : null, hn = bn ?? n, bName = bn != null ? esc(itemName(aim.berry)) : '';
    let head = `<div class="cc-label"><span>${t.shNextLabel}</span>${helpBtn('shNext')}</div>`;
    if (f.live) head += sub(`<b class="cc-warn">${spark()} ${t.shOn(f.live.n)} · ${nameOf(f.live.id)}</b>`);
    if (hn == null) head += sub(`<b>${t.shNone(num(SHINY_SCAN))}</b>`);
    else {
      const k = hn - f.w;
      const line = bn != null ? `<img class="cc-hb" src="${esc(itemSrc(aim.berry))}" alt="">${k ? t.shAheadBerry(hn, bName) : t.shNextUpBerry(hn, bName)}` : k ? t.shAhead(hn) : t.shNextUp(hn);
      head += `<div class="cc-hero"><b class="cc-big">${num(k)}</b><span>${line}</span></div>`;
      if (pace) head += sub(`${t.shEta(hm(k / pace * HOUR))} · ${t.shPace(Math.round(pace))}`);
      if (bn != null && n != null) head += sub(t.shPlainNext(n, num(n - f.w), bName));
    }
    const away1 = f.away.find((x) => x.plain);
    if (away1 && (hn == null || away1.n < hn)) head += sub(esc(t.shAwayFirst(away1.n, num(away1.n - f.w), away1.away.map(regionName))));
    // Where the next one falls on this run
    const sh = adv && !special(adv) ? shinyStep(adv) : null;
    if (sh) head += sub(sh.away?.length ? esc(t.shOnlyRun(sh.n, sh.away.map(regionName))) : sh.i < 0 ? t.shNotRun(sh.n) : t.shStepHere(sh.n, sh.i + 1, sh.i - Math.max(0, adv.node | 0)));
    let have = 0;
    try { have = f.top ? Math.max(0, +NS.Game.itemCount(f.top[0]) || 0) : 0; } catch {}
    const EAT = { lasts: t.shEatLasts, at: t.shEatAt, soon: t.shEatSoon, none: t.shEatNone, failed: t.shEatFailed, nobag: t.shEatNoBag };
    const berry = f.top ? esc(itemName(f.top[0])) : '';
    // The switches: steering, with the capture berry it eats, and the shiny berry
    const cap = topBerry('capture');
    const steerTip = t.shAutoTip(LAND_AHEAD, cap ? itemName(cap[0]) : '') + '\n' + t.shAutoPickTip(LAND_AHEAD) + (f.top ? '\n' + t.shEatTip(itemName(f.top[0]), BERRY_BLIND) : '');
    const tog = (act, on, label) => `<button class="cc-tog${on ? ' cc-on' : ''}" type="button" data-act="${act}" aria-pressed="${on}"><span>${label}</span><span class="cc-switch"><i></i></span></button>`;
    let steer = tog('shauto', shinyAuto, t.shAuto) + (shinyAuto && catchState ? sub(EAT[catchState.k](esc(itemName(catchState.key)), catchState.n)) : '')
      + (shinyAuto && drawState ? sub(EAT[drawState.k](esc(itemName(drawState.key)), drawState.n)) : '') + tog('shautopick', shinyAutoPick, t.shAutoPick);
    // The list for the region you are in, with the shinies only another opened region gives up to its last row
    const list = shinyList(f);
    let seq = '';
    if (list.length) {
      const tip = (h) => {
        if (!pace) return '';
        const b = berryWhen(h, f, pace);
        return b.covered ? t.shBerryLasts : b.now ? t.shBerryNow : t.shBerryAt(b.at);
      };
      let at = null;
      const rows = list.map((h) => {
        const k = h.n - f.w, gap = at != null && h.n > at ? `<li class="cc-fold">${t.shGap(num(h.n - at))}</li>` : '';
        at = h.n + 1;
        const more = h.plain ? (pace ? t.shAbout(hm(k / pace * HOUR)) : '') : tip(h);
        const where = h.away?.length ? `<small class="cc-warn">${esc(t.shOnlyIn(h.away.map(regionName)))}</small>` : '';
        const c = choiceAt(h.n), pk = c?.id ? `<span class="cc-picked" title="${esc((c.auto ? t.shPickedAuto : t.shPicked)(rawName(c.id)))}">${spr(c.id, 30, 26, true)}</span>` : '';
        const bi = h.plain || !f.top ? '' : `<img src="${esc(itemSrc(f.top[0]))}" width="22" height="22" alt="" title="${esc(t.shOnlyBerry(itemName(f.top[0])))}">`;
        return `${gap}<li class="cc-qi cc-ri"><span class="cc-sp">${spark(!h.plain)}</span><span class="cc-qn"><b>#${h.n}</b><small>${t.shToGo(num(k))}${more ? ` · ${more}` : ''}</small>${where}</span><span class="cc-tail">${bi}${pk}</span></li>`;
      }).join('');
      const state = f.active ? t.shBerryOn(esc(itemName(f.active)), Math.ceil(f.left / 60000)) : f.top ? t.shBerryHave(berry, num(have)) : '';
      if (f.top) steer += tog('shberry', berryAuto, t.shEat(berry)) + (berryState ? sub(EAT[berryState.k](berry, berryState.n)) : '');
      seq = `<div class="cc-sec"><div class="cc-label"><span>${t.shSeqLabel}</span>${state ? `<span class="cc-meta">${state}</span>` : ''}${helpBtn('shList')}</div><ol class="cc-q">${rows}</ol></div>`;
    }
    const switches = `<div class="cc-sec"><div class="cc-label"><span>${t.autoLabel}</span>${helpBtn('shSteer', steerTip)}</div>${steer}</div>`;
    const chips = [...shinyPicks].map((id, i) => `<button class="cc-chip" type="button" data-shpick="${id}" title="${esc(rawName(id) + (shinyOwned(id) ? ' · ' + t.shOwned : ''))}">${shinyPicks.size > 1 ? `<b class="cc-chip-n">${i + 1}</b>` : ''}<span class="cc-sp">${spr(id, 22, 20, true)}</span>${nameOf(id)}${ico('x')}</button>`).join('');
    const addChip = `<button class="cc-chip cc-add${shSearchOpen ? ' cc-on' : ''}" type="button" data-shadd aria-expanded="${shSearchOpen}">${ico('plus')}${t.shAdd}</button>`;
    const targets = `<div class="cc-sec"><div class="cc-label"><span>${t.shTargets}</span>${helpBtn('shTargets')}</div><div class="cc-chips">${chips}${addChip}</div></div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching by default, or all. Above
    // it, the shinies to pick for: the next one, then the others in the list ahead, those only a shiny berry makes shiny
    // while one is in the bag. A pick for one of those has steering eat a berry for it.
    let where = '', ln = null;
    try { normChoice(); ln = landNext(); } catch {}
    if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of [...f.ahead, ...f.away]) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      const turns = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)].slice(0, SHINY_TURNS);
      const sel = turns.find((x) => x.n === shinyOptN) || turns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], ahead: [], worth: 0, all: 0, pick: null };
      try { r = shinyRows(wn, sel.mult, shinyOptAll, true); } catch {}
      const pages = Math.ceil(r.rows.length / SHINY_REC);
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const pageRows = r.rows.slice(shinyOptPage * SHINY_REC, (shinyOptPage + 1) * SHINY_REC);
      // A row: the name and chance, then the guide rank, the draw berries it needs, the capture berry and an owned shiny
      // as marks before where and when; one this battle gives only later starts with what differs then (time of day,
      // weather, tide) and when. The full place, route included, is its title. A draw berry steering does not eat says
      // when to eat one for this battle.
      const cueName = (k) => (k === 'clear' ? t.shClear : cond(k).name), eatAt = eatSpan(pace);
      const eatWhen = wn - f.w <= eatAt ? t.shBerryNow : t.shBerryAt(wn - eatAt);
      const rows = pageRows.map((o) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        // Line two wraps only between its parts, never inside "battles 1–3"
        const nw = (s) => `<span class="cc-nw">${s}</span>`;
        const when = o.stay != null ? t.shThisRun(o.stay + 1) : t.shFresh(o.from + 1, o.to + 1);
        const span = o.at ? (o.until ? t.shLaterSpan(fmtAt(o.at), fmtAt(o.until, o.at)) : t.shLaterFrom(fmtAt(o.at))) : '';
        const cue = o.at ? `${o.keys.map((k) => (k === 'clear' ? condIcon(k, t.shClear, '🌤️') : condIcons([k]))).join('')}${nw(span)} · ` : '';
        const place = o.stay != null ? nw(when) : `${nw(esc(placeName(o.ch)))} · ${nw(when)}${!o.at && d >= o.from && d <= o.to ? ` · ${nw(`<span class="cc-okc">${t.shFreshNow}</span>`)}` : ''}`;
        const full = (o.at ? `${[...o.keys.map(cueName), span].join(' · ')} · ` : '') + (o.stay != null ? when : `${placeName(o.ch)} · ${tr(o.step.name || '')} · ${when}`);
        const to = o.rec && lineDepth(o.rec.target) > lineDepth(o.id) ? rawName(o.rec.target) : '';
        const rank = o.rec ? `<span class="cc-rk" title="${esc(t.shOptRec(o.rec.rank, to))}">${ico('medal')}${o.rec.rank}</span>`
          : o.rare ? `<span class="cc-rk cc-rare" title="${esc(t.shOptRareTip(!shinyOwned(o.id)))}">${t.shOptRare}</span>` : '';
        const draws = (o.draws || []).map((k) => {
          const auto = shinyAuto && heldCount(k) > 0, b = itemName(k);
          return `<img class="cc-bi${auto ? '' : ' cc-need'}" src="${esc(itemSrc(k))}" width="16" height="16" alt="" title="${esc(auto ? (on ? t.shCatchEat(b) : t.shDrawEat(b)) : `${t.shCatchBerry(b)} · ${eatWhen}`)}">`;
        }).join('');
        const berry = o.ok ? '' : `<img class="cc-bi${o.eat ? '' : ' cc-need'}" src="${esc(itemSrc(o.berry))}" width="16" height="16" alt="" title="${esc(o.eat ? t.shCatchEat(itemName(o.berry)) : t.shCatchBerry(itemName(o.berry)))}">`;
        const owned = shinyOwned(o.id) ? `<span class="cc-shown" title="${esc(t.shOwned)}">${spark(true)}</span>` : '';
        return `<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 32, 28, true)}</span><span class="cc-qn"><b>${nameOf(o.id)}${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''} <span class="cc-dim" title="${esc(t.shOptShareTip(rawName(o.id)))}">${t.shOptShare(pctText(o.p))}</span></b><small class="cc-wrap" title="${esc(full)}">${rank}${draws}${berry}${owned}${cue}${place}${o.places > 1 ? ` · ${nw(t.shMorePlaces(o.places - 1))}` : ''}</small></span><button class="cc-radd cc-pick${on ? ' cc-in' : ''}" type="button" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}"${!on && o.draws ? ` data-shdraw="${esc(o.draws.join(','))}"` : ''} title="${label}">${ico(on ? 'x' : 'check')}<span>${label}</span></button></li>`;
      }).join('');
      const pager = pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" data-shopt-page="-1"${shinyOptPage ? '' : ' disabled'} aria-label="${t.dexPrev}">${ico('left')}</button><span>${t.dexPage(shinyOptPage + 1, pages)}</span><button class="cc-radd" type="button" data-shopt-page="1"${shinyOptPage < pages - 1 ? '' : ' disabled'} aria-label="${t.dexNext}">${ico('right')}</button></div>` : '';
      // Why this battle cannot land a species anywhere in reach: only at another time of day, weather or tide, a place
      // gives it too late or not to the one ball, or shinyMiss says why; null when it can
      const missOf = (id) => {
        const o = r.opts.find((x) => x.id === id);
        if (o?.reach && (o.ok || o.berry)) return null;
        if (r.ahead.some((x) => x.id === id)) return 'later';
        if (o) return o.reach ? 'ball' : 'late';
        try { return shinyMiss(id, wn, sel.mult); } catch { return 'none'; }
      };
      // A pick this battle cannot catch now is marked, with why. It is judged again on every look and counts again once
      // it can be caught; meanwhile steering goes for the targets.
      const dead = chosen != null ? missOf(chosen) : null;
      // Each target this battle cannot be anywhere in reach, by why, so steering cannot land it this time
      const why = new Map();
      if (chosen == null || dead) {
        for (const id of shinyPicks) {
          const k = missOf(id);
          if (k) why.set(k, [...(why.get(k) || []), rawName(id)]);
        }
      }
      const MISS = { draw: t.shMissDraw, rate: t.shMissRate, roam: t.shMissRoam, none: t.shMissNone, ball: t.shMissBall, late: t.shMissLate, later: t.shMissLater };
      const missLine = [...why].map(([k, names]) => `<div class="cc-missline">${esc(MISS[k](wn, names))}</div>`).join('');
      // The pick shows as its row; a line names it, to cancel, while that row is on another page or not listed
      const offPage = chosen != null && !pageRows.some((o) => o.base === r.pick);
      const pick = (offPage ? sub(`${esc((choiceAt(wn)?.auto ? t.shPickedAuto : t.shPicked)(rawName(chosen)))}${dead ? ` · <b class="cc-warn">${dead === 'later' ? t.shPickWait : t.shPickDead}</b>` : ''} <button class="cc-link" type="button" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>`) : '')
        + (dead ? `<div class="cc-missline">${esc(MISS[dead](wn, [rawName(chosen)]))}</div>${sub(esc(t.shPickDeadTip))}` : '')
        + (chosen != null && !shinyAuto ? sub(esc(t.shChoiceOff), ' cc-warn') : '');
      const awayAt = shinyElsewhere(wn, sel.mult);
      const label = (r.all ? t.shCanBe(wn) : t.shCanBeNone(wn)) + (sel.berry ? t.shWhenBerry(esc(itemName(sel.berry))) : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      const turnTip = (x) => { const a = shinyElsewhere(x.n, x.mult); return [x.berry ? t.shOnlyBerry(itemName(x.berry)) : '', a ? t.shOnlyIn(a.map(regionName)) : ''].filter(Boolean).join(' · '); };
      const turnSeg = turns.length > 1 ? `<div class="cc-seg cc-wide cc-turns">${turns.map((x) => `<button type="button" data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}">#${x.n}${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}${choiceFor(x.n) ? ico('check') : ''}</button>`).join('')}</div>` : '';
      const seg = r.all ? `<div class="cc-seg cc-wide">${[[false, t.shOptWorth(r.worth)], [true, t.shOptAll(r.all)]].map(([v, l]) => `<button type="button" data-shopt-view="${v ? 'all' : 'worth'}"${v === shinyOptAll ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>` : '';
      const opts = r.rows.length ? `<ol class="cc-q">${rows}</ol>${pager}` : r.all ? `<div class="cc-empty">${t.shOptNoWorth(r.all)}</div>` : '';
      where = `<div class="cc-sec"><div class="cc-label cc-wrapl"><span>${label}</span>${helpBtn('shOpts', t.help.shOpts + '\n' + t.shRecSrc)}</div>${turnSeg}${seg}${pick}${missLine}${opts ? `<div class="cc-optlist">${opts}</div>` : ''}</div>`;
    }
    return `<div class="cc-sec">${head}</div>` + switches + targets + seq + where;
  }

  // Game Corner, read only: nothing here spins or launches. Slots: every bet's next 777 and BAR. Pachinko: the items the
  // middle hole gives next.
  const num = (n) => Math.round(n).toLocaleString('en-US');
  // An amount from 10,000 up in three significant digits, a rounded 1,000 moving up a unit: 12.3K, 4.56M or 1.2B, and
  // in Chinese 1.23 万 or 4.56 亿
  const big = (n) => {
    n = Math.round(n);
    if (Math.abs(n) < 1e4) return num(n);
    if (lang === 'zh') {
      const w = +(n / 1e4).toPrecision(3);
      return Math.abs(w) < 1e4 ? `${w} 万` : `${+(n / 1e8).toPrecision(3)} 亿`;
    }
    let i = 0, v = n;
    while (Math.abs(v) >= 1e3 && i < 3) { v /= 1e3; i++; }
    let s = +v.toPrecision(3);
    if (Math.abs(s) >= 1e3 && i < 3) { s = +(v / 1e3).toPrecision(3); i++; }
    return s + ' KMB'[i];
  };
  const itemSrc = (id) => { try { return NS.UI.itemSrc(id); } catch { return `assets/items/${id}.png`; } };
  function slotHTML() {
    const t = T(), bet = slotBet();
    let money = 0, coins = 0;
    try { money = Math.max(0, +NS.Game.S.money || 0); } catch {}
    try { coins = Math.max(0, +NS.Game.itemCount('coin') || 0); } catch {}
    const L7 = '<span class="cc-j7">777</span>', LBAR = '<span class="cc-jbar">BAR</span>', LSM = `<span class="cc-jsm">${t.slSmall}</span>`;
    const jack = (label, j, afford, extra = '') => `<div class="cc-jack">${label}${j ? `${extra}<b${j.at <= afford ? ' class="cc-okc"' : ''}>${num(j.at)}</b><small>${t.slSpins(j.at)}</small>` : '<b class="cc-dim">—</b>'}</div>`;
    const cell = (j, afford, extra = '', lead = '') => (j ? `<td${j.at <= afford ? ' class="cc-okc"' : ''}>${lead}${num(j.at)}${extra}</td>` : '<td class="cc-dim">—</td>');
    // A small win shows its three symbols as the game draws them
    const three = (kind, s) => {
      const x = SLOT_ICON[kind], mon = typeof x === 'number';
      const icon = mon ? spr(x, s, s) : `<img src="${esc(itemSrc(x))}" width="${s}" height="${s}" alt="">`;
      return `<span class="cc-jsym" title="${esc(`${mon ? rawName(x) : itemName(x)} ×3`)}">${icon.repeat(3)}</span>`;
    };
    // Cards, or on a phone one row a bet (the stylesheet shows one of the two)
    const cards = [], rows = [];
    for (const m of SLOT_MULTS) {
      const f = slotForecast(slotKey(m)), afford = Math.floor(money / (bet * m)), won = f.small ? `<i>+${big(f.small.pay * m)}</i>` : '';
      cards.push(`<div class="cc-bet${afford ? '' : ' cc-poor'}"><div class="cc-bet-h"><b>×${m}</b><span>${t.slCost(big(bet * m))}</span></div>
${jack(L7, f.seven, afford)}${jack(LBAR, f.bar, afford)}${jack(f.small ? three(f.small.kind, 18) : LSM, f.small, afford, won)}<div class="cc-bet-f">${t.slAfford(big(afford))}</div></div>`);
      rows.push(`<tr${afford ? '' : ' class="cc-poor"'}><th>×${m}</th>${cell(f.seven, afford)}${cell(f.bar, afford)}${cell(f.small, afford, won, f.small ? three(f.small.kind, 14) : '')}<td>${big(afford)}</td></tr>`);
    }
    const table = `<table class="cc-btab"><thead><tr><th></th><th>${L7}</th><th>${LBAR}</th><th>${LSM}</th><th>${t.slAffordH}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${t.slWallet(big(money), big(coins))}</span><span class="cc-meta cc-btab-cost">${t.slTabCost(num(bet))}</span>${helpBtn('slots')}</div><div class="cc-bets">${cards.join('')}</div>${table}</div>`;
  }
  function pachiHTML() {
    const t = T(), f = pachiForecast();
    const name = (b) => (b.id ? itemName(b.id) : t.pcStone);
    const icon = (b) => (b.id ? `<img src="${esc(itemSrc(b.id))}" width="24" height="24" alt="">` : '');
    const top = f.top.length ? f.top.map((b) => `<div class="cc-kv"><span>${t.pcAt(b.at)}</span><b>${icon(b)}${esc(name(b))}</b></div>`).join('')
      : `<div class="cc-empty">${t.pcNoTop(PACHI_SCAN)}</div>`;
    const cells = f.next.map((b) => `<span class="cc-cell${b.top ? ' cc-top' : b.stone ? ' cc-stone' : ''}" title="${esc(`${t.pcAt(b.at)} · ${name(b)}`)}">${icon(b)}<small>${b.at}</small></span>`).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.pcTop}</span><span class="cc-meta">${t.pcCounts(big(f.shots), big(f.boxes))}</span>${helpBtn('pachi')}</div>${top}</div>
<div class="cc-sec"><div class="cc-label"><span>${t.pcNext(f.next.length)}</span></div><div class="cc-grid">${cells}</div></div>`;
  }
  function casinoHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide cc-views">${[['slots', t.csSlots], ['pachi', t.csPachi]].map(([k, l]) => `<button type="button" data-casino="${k}"${k === casinoView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    let html;
    try { html = casinoView === 'pachi' ? pachiHTML() : slotHTML(); } catch { html = `<div class="cc-sec cc-empty">${t.unknown}</div>`; }
    return seg + html;
  }

  // Underground, read only: nothing here sends, recalls or collects. Today's bays, each tunnel's teams (worked out on
  // request), what the coming expedition numbers bring, the expeditions out now, and the mining record.
  const ugGeodeSrc = (i) => `assets/ui/underground/geode-${UG_GEODES[i]}.png`;
  const ugGeodeName = (i) => tr(UGC().LOOT.GEODES?.[i] || '');
  const ugThemeName = (key) => { const x = ugTheme(key); return x ? tr(x.name) : ''; };
  const ugHM = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return T().shHM(Math.floor(m / 60), m % 60); };
  // Loot as icons: geodes from the legendary down, plates, fossils and shards, then items by the game's price
  function ugChips(sum, max = 9) {
    const L = UGC().LOOT, chips = [];
    const add = (src, title, n) => chips.push(`<span class="cc-ugi" title="${esc(title)}"><img src="${esc(src)}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`);
    for (const i of [3, 2, 1, 0]) if (sum.geodes[i]) add(ugGeodeSrc(i), ugGeodeName(i), sum.geodes[i]);
    for (const p of sum.plates) add(ugGeodeSrc(p.t), tr(L.PLATES?.[p.type] || ''), 1);
    const fossils = {};
    for (const id of sum.fossils) fossils[id] = (fossils[id] || 0) + 1;
    for (const [id, n] of Object.entries(fossils)) add(itemSrc(UG_FOSSIL_ITEM[id] || 'old-amber'), rawName(+id), n);
    if (sum.shards) add(itemSrc('event-shard'), itemName('event-shard'), sum.shards);
    for (const [id, n] of Object.entries(sum.items).sort((a, b) => ugItemPrice(b[0]) - ugItemPrice(a[0]))) add(itemSrc(id), itemName(id), n);
    const more = chips.length - max;
    return `<div class="cc-ugl">${chips.slice(0, max).join('')}${more > 0 ? `<span class="cc-ugi cc-dim">+${more}</span>` : ''}${sum.money ? `<span class="cc-ugm">${big(sum.money)} ₽</span>` : ''}</div>`;
  }
  // Several of one species among these: the shiny ones marked so, each with its level and stat total on hover
  function ugTwins(mons) {
    const G = NS.Game, t = T(), by = new Map(), out = new Map();
    const total = (m) => { try { return Object.values(G.statsOf(m)).reduce((s, v) => s + (+v || 0), 0); } catch { return 0; } };
    for (const m of mons) { if (!by.has(m.id)) by.set(m.id, new Map()); by.get(m.id).set(m.uid, m); }
    for (const set of by.values()) if (set.size > 1) for (const m of set.values()) out.set(m.uid, { mark: m.shiny ? t.ugShiny : '', tip: t.ugTwinTip(+m.level || 1, total(m)) });
    return out;
  }
  // A team as tiles: each one's sprite with its rank, name and level, marking who leaves the party or the buddy spot (the
  // game takes them out when sent) and, faded, who is on a Candy Factory run now and cannot go; all of it on hover
  function ugTeamHTML(mons, twins) {
    const t = T(), S = NS.Game.S, party = new Set(S.team || []), buddy = S.buddy?.uid, candy = ugCandy();
    return `<div class="cc-ugmems">${mons.map((m) => {
      const tag = candy.has(m.uid) ? t.ugInCandy : party.has(m.uid) ? t.ugInParty : buddy && m.uid === buddy ? t.ugBuddy : '', tw = twins?.get(m.uid), r = rankOf(m);
      const tip = [rawName(m.id) + (tw ? tw.mark : ''), tw ? tw.tip : `Lv.${+m.level || 1}`, r && t.rankTip(RANKS[r] || r), tag].filter(Boolean).join(' · ');
      return `<span class="cc-ugmem${candy.has(m.uid) ? ' cc-ugout' : ''}" title="${esc(tip)}"><span class="cc-pic">${spr(m.id, 30, 26, !!m.shiny)}${rankBadge(r)}</span><span><b>${nameOf(m.id)}${tw ? tw.mark : ''}</b><small>Lv.${+m.level || 1}${tag ? `<em>${tag}</em>` : ''}</small></span></span>`;
    }).join('')}</div>`;
  }
  function ugTodayHTML(st) {
    const t = T(), now = NS.Game.time(), name = (key) => (key ? esc(ugThemeName(key)) : t.ugUnknownTheme), plan = ugPlanOf(st);
    // Times on the game's clock, which may run off the device's; a bay the order gives a number says which
    const rows = ugBays(st).map((b) => {
      const to = plan.has(b.bay) ? t.ugFor(plan.get(b.bay).n) : '';
      if (!b.slot) return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(b.next)}${to ? `<small>${to}</small>` : ''}</span><b class="cc-okc">${t.ugFree}</b></div>`;
      const state = b.prog?.done ? `<b class="cc-okc">${t.ugBack}</b>` : `<b>${t.ugFloor(b.prog?.floor ?? 0, +b.slot.res?.floors || 0)} · ${t.ugIn(ugHM(b.slot.end - now))}</b>`;
      return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(b.slot.theme)}<small>${[t.ugThen(name(b.next)), to].filter(Boolean).join(' · ')}</small></span>${state}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugToday}</span><span class="cc-meta">${t.ugLeft(st.left, st.perDay)} · ${t.ugNextNo(st.n)}</span>${helpBtn('ugToday')}</div>${rows}</div>`;
  }
  // The order's numbers that go now: from the next on, in turn, while each has a bay free now
  function ugGoNow(st, bays, by) {
    const go = [];
    for (const x of ugBest?.day === st.day ? ugBest.plan?.steps || [] : []) {
      if (x.n < st.n) continue;
      const b = bays.find((y) => y.bay === x.bay);
      if (x.n !== st.n + go.length || by.get(x.bay) !== x || !b || (b.slot && !b.prog?.done)) break;
      go.push(x);
    }
    return go;
  }
  // The order first, then each tunnel's first and second team from your whole PC, only to show how deep it can go there
  // (tunnels share Pokémon; the order says what goes), the tunnels the order sends to first, marked with the bay and
  // number: now, kept for later, once back, or the bay drawing it after this round. A tunnel down for a number shows how
  // deep each team gets on that number. A Pokémon sent since, gone from the PC or on a Candy Factory run shows faded,
  // and one gone on a Candy Factory run since asks to work it out again.
  function ugTeamsHTML(st) {
    const t = T();
    const btn = ugJob ? `<button type="button" class="cc-radd" data-ug="stop">${t.ugStop}</button>`
      : `<button type="button" class="cc-radd" data-ug="plan"${st.left ? '' : ' disabled'}>${ugBest ? t.ugRecalc : t.ugCalc}</button>`;
    let body;
    if (ugJob) body = `<div class="cc-empty">${t.ugCalcing(ugJob.done, ugJob.total)}</div><div class="cc-bar"><i style="width:${Math.min(100, Math.round(100 * ugJob.done / Math.max(1, ugJob.total)))}%"></i></div>`;
    else if (!ugBest) body = `<div class="cc-empty">${st.left ? t.ugTeamsNone : t.ugNoneLeft}</div>`;
    else if (ugBest.failed) body = `<div class="cc-empty">${t.ugPlanFail}</div>`;
    else if (!ugBest.rows.length) body = `<div class="cc-empty">${t.ugNoTeam}</div>`;
    else {
      const bays = ugBays(st), plan = ugPlanOf(st), go = ugGoNow(st, bays, plan), nextTo = (th) => bays.filter((b) => b.next === th);
      const candy = ugCandy(), gone = (m) => st.used[m.uid] || candy.has(m.uid) || !NS.Game.getMon(m.uid);
      const drawn = (ugBest.day === st.day ? ugBest.plan?.steps || [] : []).filter((x) => x.drawn && x.mons && x.n >= st.n);
      const all = [...ugBest.rows.flatMap((r) => r.teams.flatMap((tm) => tm.mons)), ...(ugBest.plan?.steps || []).flatMap((x) => x.mons || [])], twins = ugTwins(all);
      const ahead = (th) => (nextTo(th).length || drawn.some((x) => x.th === th) ? 1 : 0);
      const rows = [...ugBest.rows].sort((a, b) => ahead(b.th) - ahead(a.th)).map((r) => {
        const here = nextTo(r.th), steps = [...here.map((b) => plan.get(b.bay)).filter((x) => x?.mons), ...drawn.filter((x) => x.th === r.th)];
        const picked = new Set(steps.map((x) => x.k).filter((k) => k != null));
        const tags = [...here.map((b) => {
          const x = plan.get(b.bay), bay = t.ugBay(b.bay + 1);
          return !x?.mons ? t.ugNextOf(bay) : go.includes(x) ? t.ugSendTo(bay, x.n) : b.slot && !b.prog?.done ? t.ugBackTo(bay, x.n) : t.ugKeepTo(bay, x.n);
        }), ...drawn.filter((x) => x.th === r.th).map((x) => t.ugDrawnTo(x.n))].join(' · ');
        const types = (ugTheme(r.th)?.types || []).map((k) => t.typeNames[k] || k).join(' / ');
        // A tunnel down for a number shows each team's floors and start floor on that number, else on the next ones on average
        const num = steps[0]?.n, runs = ugBest.plan?.runs;
        const lines = t.ugTeam.map((label, k) => {
          const team = r.teams[k];
          if (!team) return `<div class="cc-ugtm"><span class="cc-ugk">${label}</span><small class="cc-ugnm">${t.ugNoTeam2}</small></div>`;
          const on = num != null && runs?.get(`${r.th}|${k}|${num}`), start = on ? on.start : team.start;
          const deep = on ? t.ugDeep(on.floors, true) : t.ugDeep(team.floors, team.at.every((f) => f === team.at[0]));
          const tip = on ? '' : ` title="${esc(t.ugDeepTip(team.nums.map((n, i) => [n, team.at[i]])))}"`;
          return `<div class="cc-ugtm${picked.has(k) ? ' cc-ugpick' : ''}"><span class="cc-ugk">${label}</span><span class="cc-ugsp">${team.mons.map((m) => sprRank(m, gone(m) ? 'cc-ugout' : '')).join('')}</span><b class="cc-ugd"${tip}>${deep}</b>
<span class="cc-ugnm">${ugNames(team.mons, twins)}</span>${start > 1 ? `<small class="cc-ugst">${t.ugStart(start)}</small>` : ''}</div>`;
        }).join('');
        return `<div class="cc-ugs${steps.some((x) => go.includes(x)) ? ' cc-next' : ''}"><div class="cc-ugh"><b>${esc(ugThemeName(r.th))}</b><span>${esc(types)}</span>${tags ? `<em>${esc(tags)}</em>` : ''}</div>${lines}</div>`;
      }).join('');
      const inRun = new Set(all.map((m) => m.uid).filter((u) => candy.has(u))).size;
      body = (ugBest.day !== st.day || ugBest.n0 !== st.n ? `<div class="cc-ugn cc-ugy cc-ugredo">${t.ugTeamsStale}</div>` : '')
        + (inRun ? `<div class="cc-ugn cc-ugy cc-ugredo">${t.ugCandyRedo(inRun)}</div>` : '') + ugPlanHTML(st, bays, plan, go, twins) + rows;
    }
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugPlan}</span>${helpBtn('ugPlan')}${btn}</div>${body}</div>`;
  }
  // The order: today's next numbers, each with the bay (or the bay drawing its tunnel after this round), team and start
  // floor, how deep that team gets on that number in the game's simulate, its legendary geodes and what else it brings;
  // those to send now marked so, and those a free bay is kept for marked to keep it. A number no bay takes (or whose bay
  // went otherwise) waits for a bay gone before it, or one the order keeps for nothing; numbers in a row waiting alike
  // are said once. A bay draws its next tunnel as it leaves, so the order is best worked out again after each one leaves.
  function ugPlanHTML(st, bays, by, go, twins) {
    const t = T(), plan = ugBest.day === st.day ? ugBest.plan : null, steps = plan ? plan.steps.filter((x) => x.n >= st.n) : [];
    if (!steps.length) return '';
    const now = NS.Game.time(), name = (bay) => t.ugBay(bay + 1), kept = new Map([...by].map(([bay, x]) => [bay, x.n]));
    const away = (bay) => { const b = bays.find((y) => y.bay === bay); return !!b?.slot && !b.prog?.done; };
    const no = (a, z = a) => `<span class="cc-ugno${z > a ? ' cc-ugnos' : ''}">${lang === 'zh' ? `${a}${z > a ? `–${z}` : ''}<small>号</small>` : `#${a}${z > a ? `–${z}` : ''}`}</span>`;
    const rows = [];
    for (const x of steps) {
      if (x.drawn || by.get(x.bay) === x) { rows.push(x); continue; }
      const back = bays.filter((b) => !(kept.get(b.bay) > x.n)).map((b) => name(b.bay)), last = rows[rows.length - 1];
      const wait = back.length && back.length < bays.length ? t.ugWaitFor(back.join(t.ugOr)) : t.ugWait;
      if (last?.wait === wait && last.z === x.n - 1) last.z = x.n;
      else rows.push({ wait, a: x.n, z: x.n });
    }
    const html = rows.map((x) => {
      if (x.wait) return `<div class="cc-uga cc-ugwait">${no(x.a, x.z)}<span>${x.wait}</span></div>`;
      const out = !x.drawn && away(x.bay), b = bays.find((y) => y.bay === x.bay), bay = name(x.bay);
      const head = x.drawn ? t.ugDrawnBay(esc(ugThemeName(x.th))) : `${bay} · ${esc(ugThemeName(x.th))}`;
      const tag = go.includes(x) ? `<span class="cc-pill cc-gold" title="${esc(t.ugSendTo(bay, x.n))}">${t.ugNowTag}</span>`
        : !x.drawn && !out ? `<span class="cc-pill" title="${esc(t.ugKeepTo(bay, x.n))}">${t.ugKeepTag}</span>` : '';
      const sub = [x.k != null ? t.ugTeam[x.k] : x.mons ? t.ugRest : t.ugAny, out && t.ugIn(ugHM(b.slot.end - now)), x.mons && x.start > 1 && t.ugStart(x.start)].filter(Boolean).join(' · ');
      const f = x.mons && ugForecast(x.n, x.start, x.th), legend = f ? f.legend.filter((y) => y <= x.floors) : [];
      const [apply, note] = f && !x.drawn ? ugApplyHTML(st, x, out) : ['', ''];
      const team = f ? `${ugTeamHTML(x.mons, twins)}${legend.length ? ugLegendHTML(legend) : ''}<div class="cc-ugfoot">${ugChips(ugTally(f.floors, x.floors))}${apply}</div>${note}` : '';
      return `<div class="cc-uga${go.includes(x) ? ' cc-ugnow' : ''}">${no(x.n)}<div class="cc-ugw"><div class="cc-ughd"><b>${head}</b>${tag}${x.mons ? `<b class="cc-ugd">${t.ugDeep(x.floors, true)}</b>` : ''}</div>${sub ? `<small class="cc-ugsub">${sub}</small>` : ''}${team}</div></div>`;
    }).join('');
    return `<div class="cc-ugs"><div class="cc-ugh"><b>${t.ugOrder}</b></div>${html}${plan.more > 0 ? `<div class="cc-ugn">${t.ugMore(plan.more)}</div>` : ''}</div>`;
  }
  // The floors of a number's legendary geodes, by the game's icon for them
  const ugLegendHTML = (fs) => `<div class="cc-ugleg" title="${esc(ugGeodeName(3))}"><img src="${esc(ugGeodeSrc(3))}" alt="">${esc(T().ugFloors(fs.join(lang === 'zh' ? '、' : ', '), fs.length))}</div>`;
  // A number's Apply and what to say under it: the button while its bay is free or back and is not set as the order says
  // (its team, and the start floor the game sends it from, with what to pick on the Underground screen when the team is
  // in but that floor is not); a bay out waits for it to be back
  function ugApplyHTML(st, x, away) {
    const t = T();
    if (away) return [`<button type="button" class="cc-radd" disabled title="${esc(t.ugApplyAway)}">${t.btApply}</button>`, ''];
    const held = ugHolds(x), from = ugFromOf(st, x.bay) === x.start;
    const note = ugBest.stale === x.n ? t.ugApplyStale : held && !from ? t.ugFromPick(x.start) : '';
    return [held && from ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-ug-apply="${x.n}" title="${esc(t.ugApplyTip)}">${t.btApply}</button>`, note ? `<div class="cc-ugn cc-ugy">${esc(note)}</div>` : ''];
  }
  // A team's names, each kept whole when they wrap, marked when the teams hold several of its species
  const ugNames = (mons, twins) => mons.map((m) => { const tw = twins?.get(m.uid); return `<i${tw ? ` title="${esc(tw.tip)}"` : ''}>${nameOf(m.id)}${tw ? tw.mark : ''}</i>`; }).join(lang === 'zh' ? '、' : ', ');
  // Each team's deepest expedition for this trainer, deepest first
  function ugLogHTML() {
    const t = T(), who = trainerKey();
    const day = (ms) => (ms > 0 ? new Date(ms).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' }) : '');
    const rows = ugLog.teams.filter((e) => e.who === who).slice(0, 10).map((e) => {
      const meta = [e.th && esc(ugThemeName(e.th)), e.from > 1 && t.ugStart(e.from), day(e.at), e.runs > 1 && t.ugRuns(e.runs)].filter(Boolean).join(' · ');
      return `<div class="cc-ugtm cc-uglog"><span class="cc-ugsp">${e.mons.map((m) => spr(m.id, 30, 26, m.s)).join('')}</span><b class="cc-ugd">${t.ugDeep(e.best, true)}</b><span class="cc-ugnm">${ugNames(e.mons)}</span>${meta ? `<small class="cc-ugst">${meta}</small>` : ''}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span></div>${rows || `<div class="cc-empty">${t.ugLogNone}</div>`}</div>`;
  }
  // Today's coming numbers (or tomorrow's first when none is left) from the chosen start floor: where their geodes lie
  function ugAheadHTML(st) {
    const t = T(), starts = ugStarts(st), from = starts.includes(ugFrom) ? ugFrom : 1, sep = lang === 'zh' ? '、' : ', ';
    const seg = starts.length > 1 ? `<div class="cc-ugfrom"><span>${t.ugFromH}</span><div class="cc-seg cc-turns">${starts.map((s) => `<button type="button" data-ug-from="${s}"${s === from ? ' class="cc-sel"' : ''}>${s}</button>`).join('')}</div></div>` : '';
    const rows = Array.from({ length: Math.max(1, st.left) }, (_, k) => {
      const n = st.n + k, at = [[], [], [], []];
      ugForecast(n, from).floors.forEach((list, i) => { for (const x of list) if (x.k === 'geode' || x.k === 'plate') at[x.t]?.push(i + 1); });
      // Most precious first, a floor holding two of a tier written once
      const groups = [3, 2, 1, 0].filter((i) => at[i].length).map((i) => {
        const fs = [];
        for (const f of at[i]) { const last = fs[fs.length - 1]; if (last?.f === f) last.n++; else fs.push({ f, n: 1 }); }
        const list = fs.map((x) => (x.n > 1 ? `${x.f}×${x.n}` : x.f)).join(sep);
        return `<span class="cc-ugt${i === 3 ? ' cc-ugy' : ''}" title="${esc(ugGeodeName(i))}"><img src="${esc(ugGeodeSrc(i))}" alt="">${esc(t.ugFloors(list, fs.length))}</span>`;
      }).join('');
      return `<div class="cc-uga"><span class="cc-ugno">${lang === 'zh' ? `${n}<small>号</small>` : `#${n}`}</span><span class="cc-ugg">${groups || `<span class="cc-dim">${esc(t.ugNoGeode(UG_SCAN))}</span>`}</span></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugAhead}</span>${helpBtn('ugAhead')}</div>${seg}${rows}</div>`;
  }
  // The expeditions out: where they are, and what is still to come (all of it once back)
  function ugAwayHTML(st) {
    const t = T(), now = NS.Game.time();
    const rows = st.slots.filter((s) => s.res && Array.isArray(s.mons)).map((s) => {
      let p = null;
      try { p = NS.Underground.progress(s); } catch {}
      const floors = Math.max(0, +s.res.floors || 0), at = p ? p.floor : 0, loot = Array.isArray(s.res.loot) ? s.res.loot : [];
      const state = p?.done ? `<b class="cc-ugd cc-okc">${t.ugBack}</b>` : `<b class="cc-ugd">${t.ugFloor(at, floors)}</b>`;
      const legend = p?.done ? [] : loot.map((list, i) => (i >= at && i < floors && list.some((x) => (x.k === 'geode' || x.k === 'plate') && x.t === 3) ? i + 1 : 0)).filter(Boolean);
      const sum = p?.done ? ugTally(loot, at) : ugTally(loot.map((list, i) => (i >= at ? list : [])), floors);
      return `<div class="cc-ugs"><div class="cc-ughd"><b>${t.ugBay((Number.isInteger(s.bay) ? s.bay : 0) + 1)} · ${esc(ugThemeName(s.theme))}</b>${state}</div>${p?.done ? '' : `<small class="cc-ugsub">${t.ugIn(ugHM(s.end - now))}</small>`}${ugTeamHTML(s.mons)}${legend.length ? ugLegendHTML(legend) : ''}
<div class="cc-ugfoot"><span class="cc-ugn">${p?.done ? t.ugGot : t.ugStill}</span>${ugChips(sum)}</div></div>`;
    }).join('');
    return rows ? `<div class="cc-sec"><div class="cc-label"><span>${t.ugAway}</span></div>${rows}</div>` : '';
  }
  function mineHTML() {
    const t = T();
    if (!ugOpen()) {
      const b = UGC()?.OPEN_BADGE || '';
      let icon = '';
      try { icon = NS.STORY.badgeHtml(b, 1, 'cc-si') || ''; } catch {}
      return `<div class="cc-sec cc-empty">${icon}<span>${esc(t.ugLocked(tr('Badge ' + b)))}</span></div>`;
    }
    const st = ugState();
    if (!st) return `<div class="cc-sec cc-empty">${t.ugNoSave}</div>`;
    let html = '';
    for (const part of [ugTodayHTML, ugTeamsHTML, ugAheadHTML, ugAwayHTML, ugLogHTML]) {
      try { html += part(st); } catch { html += `<div class="cc-sec cc-empty">${t.unknown}</div>`; }
    }
    return html;
  }

  // Battles: each fight with the chance of the team the game sends now and of the best team found, worked out on demand
  // Why the game leaves one of the team held out of the fight, next to those it sends: one of each kind, a pair it keeps
  // apart, one legendary in Elite, or the region's rule
  function btCutWhy(f, sent, u) {
    const G = NS.Game, t = T(), m = G.getMon(u), with_ = sent.map((k) => G.getMon(k)).filter(Boolean);
    if (m && btCan(f, m) && f.kind !== 'gym') {
      if (with_.some((k) => G.speciesOf(k) === G.speciesOf(m))) return t.btCutKind;
      const pair = with_.find((k) => G.teamApart(m, k));
      if (pair) return t.btCutApart(rawName(pair.id));
      if (f.kind === 'elite' && G.isLegend(m.id)) return t.btCutLegend;
    }
    return t.btCutHere;
  }
  // A team's Pokémon; those the game leaves out of the fight (cut, each with why) faded, and why on hover; then any more
  // given (a raid's allies)
  function btTeamHTML(uids, cut = null, more = '') {
    const t = T();
    return `<span class="cc-ugsp">${uids.map((u) => [u, btMon(u)]).filter(([, m]) => m).map(([u, m]) => {
      const out = !NS.Game.getMon(u), why = cut?.get(u);
      return sprRank(m, why ? 'cc-btcut' : out ? 'cc-btout' : '', why || (out ? t.btAwayTag : ''));
    }).join('')}${more}</span>`;
  }
  // A raid's allies, after your two: each one's pair, set apart, with whose it is on hover
  const btAllyName = (o) => (o.friend ? T().btRaidFriend(o.name) : o.name);
  const btAlliesHTML = (keys, info) => keys.map((k) => info?.[k]).filter(Boolean).map((o) => o.mons.map((m, i) => `<span${i ? '' : ' class="cc-btsep"'} title="${esc(`${rawName(m.id)} Lv.${+m.level || 1} · ${btAllyName(o)}`)}">${spr(m.id, 30, 26, !!m.shiny)}</span>`).join('')).join('');
  // Of a team, those out on an expedition and when they are back: the last of their expeditions to end, or back already
  function btAwayNote(uids) {
    const t = T(), out = uids.filter((u) => !NS.Game.getMon(u) && btAwaySlot(u));
    if (!out.length) return '';
    const names = out.map((u) => rawName(btMon(u).id)).join(lang === 'zh' ? '、' : ', '), now = NS.Game.time();
    let ms = -1;
    for (const s of new Set(out.map(btAwaySlot))) {
      let p = null;
      try { p = NS.Underground.progress(s); } catch {}
      if (!p?.done) ms = Math.max(ms, (+s.end || 0) - now);
    }
    return ms < 0 ? t.btAwayBack(names) : t.btAwayIn(names, ugHM(ms));
  }
  // A team's result: its chance to win; for the Pokéblock boss the step the boss is raised to, for the Candy Factory the
  // floor reached on average, and for Arceus the damage. Hovering tells the rest: the runs won (and for a raid, the
  // turns the boss held), the boss's last bar and the Pokéblocks it brings, the furthest floor, Arceus's spread.
  function btScoreHTML(f, x) {
    const t = T();
    if (f.kind === 'bloc') {
      const s = NS.BlocBoss.stepsOf(f.day.taste)?.[x.step] || {};
      const items = Object.entries(x.items || {}).filter(([, n]) => n > 0).map(([id, n]) => `${itemName(id)} ×${n}`);
      return `<b class="cc-btp cc-okc" title="${esc([t.btBar(Math.round(100 * (1 - x.pct))), ...items].join(' · '))}">${esc(t.btStep(s.lv, s.r ? BT_ROMAN[s.r - 1] || s.r : 0))}</b>`;
    }
    if (f.kind === 'candy') return `<b class="cc-btp cc-okc" title="${esc(t.btFloors(Math.round(x.floor), x.top))}">${esc(t.btFloor(Math.round(x.floor)))}</b>`;
    if (f.kind === 'wb') return `<b class="cc-btp cc-okc" title="${esc(t.btWbTip(num(x.lo), num(x.hi), x.s))}">${esc(t.btWbDmg(num(x.dmg)))}</b>`;
    const p = Math.round((100 * x.wins) / Math.max(1, x.n));
    return `<b class="cc-btp ${p >= 90 ? 'cc-okc' : p >= 60 ? 'cc-ugy' : 'cc-btlo'}" title="${esc(f.kind === 'raid' && x.wins ? t.btRaidWon(x.wins, x.n, Math.round(10 * x.turns) / 10) : t.btWon(x.wins, x.n))}">${esc(t.btRate(p))}</b>`;
  }
  function btRowHTML(f) {
    const t = T(), LZ = NS.LegendZones, ST = NS.STORY, r = btRes[f.key], job = btJob?.key === f.key ? btJob : null;
    const tier = () => t.btTier(BT_ROMAN[f.tier - 1] || f.tier);
    let icon = null, name = '', sub = '', img = '', shiny = false;
    if (btZone(f)) {
      const when = () => { try { return esc(LZ.whenText(LZ.get(f.id)) || ''); } catch { return ''; } };
      icon = f.foe; name = nameOf(f.foe);
      sub = f.kind === 'elite' ? tier() + (f.shut ? ` · ${when()}` : '') : f.state === 'open' ? t.btOpenNow : f.state === 'sealed' ? t.btSealed : when();
    } else if (f.kind === 'league') {
      // The champion's last Pokémon stands for the league
      const last = ST.chaptersOf(f.reg).filter((ch) => ST.CHAPTERS[ch]?.league).pop();
      icon = ST.CHAPTERS[last]?.steps?.find((s) => s.kind === 'gym')?.team?.at(-1)?.[0];
      name = esc(t.btLeagueName(regionName(f.reg))); sub = tier();
    } else if (f.kind === 'bloc') {
      icon = f.day?.boss; name = f.day ? nameOf(f.day.boss) : esc(t.btBloc);
      sub = f.day ? [t.btBloc, t.btTastes[f.day.taste] || esc(f.day.taste), f.played ? t.btPlayed : ''].filter(Boolean).join(' · ') : '';
    } else if (f.kind === 'candy') {
      img = itemSrc('rare-candy'); name = esc(t.btCandy);
      sub = [f.day ? esc(t.btCandySub(t.typeNames[f.day.type] || f.day.type, f.best)) : '', f.played ? t.btPlayed : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'tower') {
      img = 'assets/trainers/anabel.png'; name = esc(t.btTower);
      sub = [f.best ? t.btTowerBest(f.best) : t.btTowerNone, f.floor ? t.btTowerAt(f.floor) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'raid') {
      // The boss, shiny as the game shows it; today's tries and the Master Ball gauge, full as the game's ready
      const C = NS.CONFIG.RAID, here = esc(t.btRaid(regionName(f.reg)));
      icon = f.boss; shiny = true; name = f.boss != null ? nameOf(f.boss) : here;
      sub = [f.boss != null ? here : '', f.done ? t.btRaidDone : f.tries ? t.btRaidTries(f.tries) : '', !f.done && f.pity ? (f.pity >= C.PITY - 1 ? t.btRaidPityReady : t.btRaidPity(f.pity, C.PITY)) : ''].filter(Boolean).join(' · ');
    } else if (f.kind === 'wb') {
      // Arceus: the day of its shield, the day's boost and today's attacks left; or that it can be caught
      const st = f.st, C = NS.CONFIG.WORLDBOSS;
      icon = 493; name = nameOf(493);
      sub = (st.phase === 'shield' ? [t.btWbDay(st.day + 1, C.SHIELD_DAYS), st.boost > 1 ? t.btWbBoost(st.boost) : '', t.btWbLeft(f.left)] : [t.btWbCatch]).filter(Boolean).join(' · ');
    } else {
      icon = f.gym.team?.at(-1)?.[0]; name = esc(tr(f.gym.leader || f.gym.name)); sub = `${esc(chapterName(f.ch))} · ${f.here ? t.btHere : t.btFurthest}`;
    }
    // A fight waiting its turn in Work out all says so
    const busy = btBusy(f), off = btOff(f), queued = !job && !!btAll && btAll.keys.indexOf(f.key) > btAll.at;
    const btn = job ? `<button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : queued ? `<button type="button" class="cc-radd" disabled>${t.btQueued}</button>`
      : `<button type="button" class="cc-radd" data-bt-calc="${esc(f.key)}"${btJob || btAll || off ? ' disabled' : ''}>${r && !r.failed ? t.btRecalc : t.btCalc}</button>`;
    let body = '';
    if (job) body = `<div class="cc-btc">${t.btWorking(job.runs)}</div><div class="cc-bar"><i style="width:${Math.min(95, Math.round((100 * (Date.now() - job.t0)) / (BT_MS + 5000)))}%"></i></div>`;
    else if (btDaily(f) && !f.day) body = `<div class="cc-btc">${t.btNoDay}</div>`;
    else if (f.kind === 'raid' && !f.ready) body = `<div class="cc-btc">${t.btRaidNoDay}</div>`;
    else if (f.kind === 'raid' && !f.drawn && !f.done) body = `<div class="cc-btc">${t.btRaidNoAllies}</div>`;
    else if (f.kind === 'wb' && f.st.phase === 'shield' && !f.left) body = `<div class="cc-btc">${t.btWbNoLeft}</div>`;
    else if (f.kind === 'candy' && busy && !r) body = `<div class="cc-btc">${t.btRunning}</div>`;
    else if (r?.failed) body = `<div class="cc-btc">${t.btFail}</div>`;
    else if (f.kind === 'tower' && r) {
      // The run under way, then a fresh one: the floors cleared on average, the runs with the lowest and highest on
      // hover, and where it starts from
      const line = (label, x) => `<span class="cc-btk"><span class="cc-btl">${label}</span><b class="cc-btp cc-okc" title="${esc(t.btTowerRuns(x.n, Math.round(x.floor), x.lo, x.hi))}">${esc(t.btFloor(Math.round(x.floor)))}</b></span><span class="cc-btc">${esc(t.btTowerFrom(x.from, x.left))}</span><span class="cc-bte"></span>`;
      body = r.closed ? `<div class="cc-btc">${t.btTowerNo}</div>` : `<div class="cc-btg">${r.cont ? line(t.btTowerCont, r.cont) : ''}${line(t.btTowerFresh, r.fresh)}</div>`;
    }
    else if (f.kind === 'wb' && r && !r.none && !r.failed) {
      // The team the game sends next, then the best and Apply, or that it is the best; then the day's later attacks and
      // the day's damage, with the game's own picks' when they deal less
      const line = (label, x, end = '') => `<span class="cc-btk"><span class="cc-btl">${label}</span>${btScoreHTML(f, x)}</span>${btTeamHTML(x.uids)}<span class="cc-bte">${end}</span>`;
      const label = r.now.game ? t.btWbGame : t.btNow;
      const head = r.best.uids.join() === r.now.uids.join() ? line(label, r.now, r.applied ? doneHTML(t.btApplied) : `<span class="cc-btc">${t.btSame}</span>`)
        : line(label, r.now) + line(t.btBest, r.best, `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${btJob ? ' disabled' : ''}>${t.btApply}</button>`);
      body = `<div class="cc-btg">${head}${r.later.map((x, i) => line(t.btWbNext(i + 2), x)).join('')}</div>`
        + (r.later.length ? `<div class="cc-btc">${esc(t.btWbTotal(r.later.length + 1, num(r.total), r.total > r.gameTotal ? num(r.gameTotal) : ''))}</div>` : '')
        + (r.stale ? `<div class="cc-btc cc-btlo">${t.btStale}</div>` : '');
    }
    else if (r?.none) body = `<div class="cc-btc">${t.btNoMons}</div>`;
    else if (r?.shut) body = `<div class="cc-btc">${t.btShut}</div>`;
    else if (r) {
      // Each team: its label and chance, its Pokémon, then Apply for the best team, or that the team in place is the best
      // or that no team wins; with no team winning, the best offered is the one coming closest, said below. The team in
      // place shows as the game holds it, those its rules leave out faded, with who and why in a line below; a fight shut
      // now was played as when it opens.
      const sent = r.now?.uids || [], lost = !btDaily(f) && !r.best.wins, raid = f.kind === 'raid';
      const cut = new Map((r.now?.held || []).filter((u) => !sent.includes(u) && btMon(u)).map((u) => [u, btCutWhy(f, sent, u)]));
      // A raid's team is your two and its allies' pairs
      const team = (x) => (raid ? btTeamHTML(x.uids, null, btAlliesHTML(x.allies, r.allies)) : x === r.now ? btTeamHTML(x.held || x.uids, cut) : btTeamHTML(x.uids));
      const line = (label, x, end = '') => `<span class="cc-btk"><span class="cc-btl">${label}</span>${btScoreHTML(f, x)}</span>${team(x)}<span class="cc-bte">${end}</span>`;
      const same = r.now && r.best.uids.join() === r.now.uids.join() && (!raid || r.best.allies.join() === r.now.allies.join());
      const allies = raid ? `<div class="cc-btc">${esc(t.btRaidWith((same ? r.now : r.best).allies.map((k) => r.allies[k]).filter(Boolean).map(btAllyName).join(lang === 'zh' ? '、' : ', ')))}</div>` : '';
      const notes = [...new Set(cut.values())].map((why) => `<div class="cc-btc">${esc(t.btCutNote([...cut].filter(([, w]) => w === why).map(([u]) => rawName(btMon(u).id)).join(lang === 'zh' ? '、' : ', '), why))}</div>`).join('')
        + (r.when ? `<div class="cc-btc">${t.btAtOpen}</div>` : '') + (r.stale ? `<div class="cc-btc cc-btlo">${t.btStale}</div>` : '');
      if (same) body = `<div class="cc-btg">${line(t.btNow, r.now, r.applied ? doneHTML(t.btApplied) : `<span class="cc-btc">${lost ? t.btNoWin : t.btSame}</span>`)}</div>${allies}${notes}`;
      else {
        // Apply waits for the fight, run or raid under way and for Pokémon out on an expedition, saying why on hover
        const away = btAwayNote(r.best.uids), why = busy ? (f.kind === 'candy' ? t.btRunning : raid ? t.btRaidBusy : t.btFighting) : away;
        const apply = `<button type="button" class="cc-radd" data-bt-apply="${esc(f.key)}"${busy || away || btJob ? ' disabled' : ''}${why ? ` title="${esc(why)}"` : ''}>${t.btApply}</button>`;
        body = `<div class="cc-btg">${r.now ? line(t.btNow, r.now) : ''}${line(t.btBest, r.best, apply)}</div>${allies}${lost ? `<div class="cc-btc">${t.btNoWinBest}</div>` : ''}${notes}`;
      }
    }
    return `<div class="cc-bt"><div class="cc-bth"><span class="cc-sp">${img ? `<img src="${esc(img)}" width="28" height="28" alt="">` : icon != null ? spr(icon, 32, 28, shiny) : ''}</span><span class="cc-btname"><b>${name}</b><small>${sub}</small></span>${btn}</div>${body}</div>`;
  }
  // The Battles page: tabs for the kinds of fight (the game's Raids page as one) and, for legend zones and Elite legends,
  // for the regions in the game's order, then the fights of the tab picked. A tab holding the fight being worked out
  // carries a dot, as the others wait.
  function battleHTML() {
    const t = T(), fights = btFights(), kindOf = (f) => (btHub(f) ? 'raid' : f.kind);
    const views = BT_VIEWS.filter((v) => fights.some((f) => kindOf(f) === v));
    if (!views.length) return `<div class="cc-sec cc-empty">${t.btNone}</div>`;
    const view = views.includes(btView) ? btView : views[0], job = btJob ? fights.find((f) => f.key === btJob.key) : null;
    const seg = (cls, attr, items, sel) => `<div class="cc-seg cc-wide cc-turns${cls}">${items.map(([k, label, busy]) => `<button type="button" ${attr}="${esc(k)}"${k === sel ? ' class="cc-sel"' : ''}${busy ? ' data-busy' : ''}>${label}</button>`).join('')}</div>`;
    let list = fights.filter((f) => kindOf(f) === view), regs = '';
    if (view === 'zone' || view === 'elite') {
      // The region picked last, else the one you are in, else the first
      const order = (NS.STORY.REGIONS || []).map((r) => r.key), rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
      const keys = [...new Set(list.map((f) => f.reg))].sort((a, b) => rank(a) - rank(b));
      const reg = keys.includes(btReg) ? btReg : keys.includes(curRegion()) ? curRegion() : keys[0];
      if (keys.length > 1) regs = seg('', 'data-bt-reg', keys.map((k) => [k, esc(regionName(k)), job && kindOf(job) === view && job.reg === k]), reg);
      list = list.filter((f) => f.reg === reg);
    }
    const tabs = views.length > 1 ? seg(' cc-views', 'data-bt-view', views.map((v) => [v, t.btTabs[v], job && kindOf(job) === v]), view) : '';
    const title = { raid: t.btRaids, zone: t.btLegends, elite: t.btElite, league: t.btLeague, gym: t.btGyms }[view];
    // Work out all: the fights of this tab that can be worked out, in the list's order; while it runs, the one at and Stop
    const keys = list.filter((f) => !btOff(f)).map((f) => f.key);
    const all = btAll ? `<span class="cc-meta">${Math.min(btAll.at + 1, btAll.keys.length)}/${btAll.keys.length}</span><button type="button" class="cc-radd" data-bt-stop>${t.btStop}</button>`
      : keys.length > 1 ? `<button type="button" class="cc-radd" data-bt-all="${esc(keys.join(' '))}"${btJob ? ' disabled' : ''}>${t.btAll}</button>` : '';
    return `${tabs}<div class="cc-sec"><div class="cc-label"><span>${title}</span>${helpBtn('battle')}${all}</div>${regs}${list.map(btRowHTML).join('')}</div>`;
  }

  // Eggs: the incubator, the next egg and the next shiny egg, and the next 20
  function eggHTML() {
    const t = T(), v = eggView();
    if (!v) return `<div class="cc-sec cc-empty">${t.eggNoSave}</div>`;
    const hm = (ms) => { const m = Math.ceil(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
    const card = (title, meta, body, tools = '') => `<div class="cc-sec"><div class="cc-label"><span>${title}</span>${meta ? `<span class="cc-meta">${meta}</span>` : ''}${tools}</div>${body}</div>`;
    const row = (sprite, name, line, tail = '') => `<li class="cc-qi cc-ri"><span class="cc-sp">${sprite}</span><span class="cc-qn"><b>${name}</b><small>${line}</small></span>${tail}</li>`;
    // Unlinked games settle shiny locally (solid); a linked game's marks are guesses until the server answers
    const shinyPill = (settled) => `<span class="cc-pill ${settled ? 'cc-shiny' : 'cc-gold'}">${settled ? t.eggShiny : t.eggMaybe}</span>`;
    const lays = (e) => row(spr(e.species, 32, 28, e.shiny === true), nameOf(e.species), t.eggFrom(nameOf(e.parent)) + (e.toGo ? ` · ${t.eggToGo(e.toGo)}` : ''),
      e.shiny === true && !e.toGo ? shinyPill(!v.linked) : '');
    // A linked game: the server decides shiny and the marks here are guesses, switched off once its results disagree
    const tag = v.predOff ? `<span class="cc-pill cc-bad">${t.eggPredOffTag}</span>` : v.linked ? `<span class="cc-pill">${t.eggLinkedTag}</span>` : '';
    const help = helpBtn('eggs', t.help.eggs + (v.predOff ? '\n' + t.eggPredOff : v.linked ? '\n' + t.eggLinked : ''));

    const inc = v.incubator.map((e) => {
      const pill = e.shiny === true ? shinyPill(true) : e.shiny === false ? '' : e.guess ? shinyPill(false) : `<span class="cc-pill">${t.eggPending}</span>`;
      const line = `${e.k === null ? '' : `#${e.k} · `}${e.ready ? `<span class="cc-okc">${t.eggReady}</span>` : hm(e.left)}`;
      return `<li class="cc-qi cc-ri"><span class="cc-sp">${spr(e.id, 32, 28, e.shiny === true)}</span><span class="cc-qn"><b>${nameOf(e.id)}</b><small>${line}</small>${
        e.ready ? '' : `<div class="cc-bar"><i style="width:${e.pct}%"></i></div>`}</span>${pill}</li>`;
    }).join('');
    let h = card(t.eggInc, v.hatched ? t.eggHatched(num(v.hatched)) : '', inc ? `<ol class="cc-q">${inc}</ol>` : `<div class="cc-empty">${t.eggIncEmpty}</div>`, tag + help);

    if (!v.nextEgg) h += card(t.eggNext, '', `<div class="cc-empty">${t.eggNoParent}</div>`);
    else {
      h += card(t.eggNext, v.charges ? t.eggBerry(v.charges) : '', `<div class="cc-eggno"><b class="cc-big">#${v.nextEgg.k}</b></div><ol class="cc-q">${lays(v.nextEgg)}</ol>`);
      if (v.nextShiny) h += card(v.nextEgg.shiny ? t.eggAfterShiny : t.eggNextShiny, '',
        `<div class="cc-eggno"><b class="cc-big">#${v.nextShiny.k}</b></div><ol class="cc-q">${lays({ ...v.nextShiny, shiny: true })}</ol>`);
      else if (v.nextShiny === false) h += card(t.eggNextShiny, '', `<div class="cc-empty">${t.eggNone}</div>`);
      const cells = v.upcoming.map((e) => {
        const tip = esc(`#${e.k} · ${rawName(e.parent)} → ${rawName(e.species)}`);
        return `<span class="cc-cell${e.shiny ? ' cc-shiny' : ''}" title="${tip}">${spr(e.species, 28, 24, !!e.shiny)}${e.shiny ? spark() : ''}</span>`;
      }).join('');
      const shinies = v.upcoming.filter((e) => e.shiny).length;
      h += card(t.eggUpcoming(v.upcoming.length), v.predOff ? '' : t.eggShinyCount(shinies), `<div class="cc-grid">${cells}</div>`);
    }
    return h;
  }

  // The page drawn anew goes into the panel in place: a node whose like is drawn at the same spot stays, taking the new
  // attributes and children (a sprite keeps its painted image), and only the rest is swapped, so the panel updates
  // without flashing and keeps what is under the pointer, focused or scrolled
  function morph(el, html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    patch(el, tpl.content);
  }
  function patch(to, from) {
    const olds = [...to.childNodes], news = [...from.childNodes];
    news.forEach((y, i) => {
      const x = olds[i];
      if (!x) to.appendChild(y);
      else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && ['spr', 'w', 'h'].some((k) => x.dataset[k] !== y.dataset[k]))) to.replaceChild(y, x);
      else if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; }
      else {
        // A sprite's image and size are its painting, not in the page drawn
        const painted = x.dataset.spr != null;
        for (const { name } of [...x.attributes]) if (!y.hasAttribute(name) && !(painted && (name === 'src' || name === 'style'))) x.removeAttribute(name);
        for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
        patch(x, y);
      }
    });
    for (let i = olds.length - 1; i >= news.length; i--) olds[i].remove();
  }
  let lastHtml = '', lastRun = '';
  function render(force) {
    if (off) return;
    if (!panel) return;
    const t = T(), mode = autoMode();
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.l === lang));
    for (const [k, label] of TABS) {
      const b = panel.querySelector(`[data-tab="${k}"]`);
      b.classList.toggle('cc-sel', k === tab);
      b.setAttribute('aria-label', t[label]);
    }
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(tab); });
    for (const b of els.modes) {
      const m = b.dataset.mode;
      b.textContent = m === 'steps' ? t.modeSteps(stepAt) : t.modes[m];
      b.title = m === 'steps' ? t.modeTips.steps(stepAt) : t.modeTips[m];
    }
    // The head's chip: what runs, with a sparkle while steering is on too
    const run = mode || shinyAuto ? esc(mode ? (mode === 'steps' ? t.modeSteps(stepAt) : t.modes[mode]) : t.modeShiny) + (mode && shinyAuto ? spark() : '') : '';
    if (run !== lastRun) { els.run.innerHTML = run; lastRun = run; }
    els.run.hidden = !run;
    els.run.title = [mode && (mode === 'steps' ? t.modeTips.steps(stepAt) : t.modeTips[mode]), shinyAuto && t.shAuto].filter(Boolean).join(' · ');
    els.set.title = t.setTitle;
    els.set.setAttribute('aria-label', t.setTitle);
    // A newer version: the head's chip, and in the settings the version with links to update and to what's new; Check
    // now says so while it asks
    checkUpdate();
    const nv = newVersion();
    els.upd.hidden = !nv;
    if (nv) { els.upd.textContent = t.updChip(nv); els.upd.title = t.updTip(nv, VERSION); }
    panel.querySelectorAll('[data-updchk]').forEach((b) => { const on = b.dataset.updchk === '1'; b.textContent = on ? t.updOn : t.updOff; b.classList.toggle('cc-sel', on === updateCheck); });
    els.ver.textContent = nv ? `${VERSION} → ${nv}` : `${VERSION}${(updateCheck || updateAsked) && update?.tag && !updateFailed ? ` · ${t.updLatest}` : ''}`;
    els.updNow.textContent = updateAsking ? t.updAsking : t.updNow;
    els.updNow.disabled = updateAsking;
    els.updRow.hidden = !nv;
    if (nv) els.updNotes.href = `https://github.com/${REPO}/releases/tag/${encodeURIComponent(update.tag)}`;
    qtop.hidden = !(tab === 'queue' || (tab === 'shiny' && shinyView === 'wild' && shSearchOpen));
    if (qtop.hidden) sugEl.hidden = true;
    if (tab === 'dex') dexControls();
    searchEl.placeholder = tab === 'shiny' ? t.shSearch : t.qSearch;
    const fresh = notice && Date.now() - noticeAt < 20000;
    const stat = (fresh && notice) || status || (replays ? t.restarted(replays) : '');
    statEl.textContent = stat;
    statEl.title = stat;   // one line in the footer; the full text on hover
    statEl.classList.toggle('cc-gold', !!fresh);
    statEl.hidden = !stat;
    syncControls();
    if (!panel.classList.contains('cc-open') || dragging != null) return;
    // Names, then form labels for a language the game has not loaded; drawn again once something new came in
    const had = [nameDict[lang], formDict[lang]];
    if (!had[0] || !had[1]) loadNames(lang).then(() => { if (nameDict[lang] && (nameDict[lang] !== had[0] || formDict[lang] !== had[1])) render(true); });

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else html = tab === 'queue' ? huntHTML() : tab === 'dex' ? dexHTML() : tab === 'shiny' ? shinyTabHTML() : tab === 'slots' ? casinoHTML() : tab === 'mine' ? mineHTML() : tab === 'battle' ? battleHTML() : chapterHTML();
    if (force || html !== lastHtml) { morph(body, html); lastHtml = html; hydrate(body); }
  }

  function tick(force) {
    if (off) return;
    if (isOff() || warned()) { shutDown(); return; }
    landing = null;
    if (!ownsGameLock()) { cancelQueued(); render(force === true); return; }
    status = '';
    if (NS && ADV() && NS.STORY?.CHAPTERS) {
      normQueue();
      try { trackPace(); } catch {}
      try { trackDrops(); } catch {}
      try { ugRecord(); } catch {}
      if (!document.hidden && !restoring && store.get(LOOP_KEY, null)) restoreLoops();
      if (restoring) { render(force === true); return; }
      if (document.hidden) { render(force === true); return; }   // the game is paused; onHide hands over to its own loop
      // Shiny landing goes first: while it holds a run or moves for a shiny, the other modes wait
      if (shinyAuto) { try { landTick(); } catch { landing = null; } }
      try { berryTick(); } catch { berryState = null; }
      try {
        normHome();
        const mode = landing ? null : homeDue() ? 'back' : autoMode();
        if (mode === 'back') homeTick();
        else if (mode === 'queue') queueTick();
        else if (mode === 'items') itemTick();
        else if (mode === 'steps') stepTick();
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
