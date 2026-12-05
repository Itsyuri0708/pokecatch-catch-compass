// ==UserScript==
// @name         PokeCatch Tools
// @name:zh-CN   PokeCatch 工具箱
// @namespace    seal.pokecatch.catchcompass
// @version      4.3.0
// @description  Poke'Catch toolbox: what each chapter lets you catch now and has given you so far, a full Pokédex with every source, a hunting queue that travels and replays on its own, the next wild shiny and steering it to a target, the next daycare eggs, and the Game Corner slot results and what the pachinko's middle hole gives next.
// @description:zh-CN  Poke'Catch 工具箱：本章能抓什么、挂图拿到了什么、完整图鉴和获取途径、自动跑图的捕捉队列、下一只野生异色和卡异色、培育屋接下来的蛋、游戏城老虎机结果和弹珠台中间洞的奖品预测。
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
  const BUILD = 'eb828bb48d';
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
  window.__pcTools = '4.3.0';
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
      title: 'PokeCatch 工具箱', tabChapter: '本章', tabQueue: '队列', tabDex: '图鉴', tabShiny: '异色', tabEgg: '孵蛋', tabSlots: '游戏城',
      step: (a, b) => `第 ${a}/${b} 步`, indoor: '室内', clear: '无特殊天气',
      other: '换时间或天气才有',
      uncaught: '未收录',
      last: (s, n) => `目标最后在第 ${s} 步，还剩 ${n} 步`, lastHere: '这一步是最后的目标',
      noneAhead: '后面没有目标了', noneChapter: '这个时间和天气下本章没有目标', noPicks: '点下面的宝可梦设为目标',
      auto: '过了目标自动重玩本章', extra: '结束本轮前再多打', extraUnit: '步', stepAutoA: '打到第', stepAutoB: '步自动重玩本章',
      willReplay: (s) => `本轮会在第 ${s} 步之后重玩`, restarted: (n) => `已自动操作 ${n} 次`,
      special: '活动、联盟、塔和传说区域里不计算',
      loading: '等游戏加载…', noHook: '没接上游戏，请刷新页面', paused: '连续几轮路线里都没有目标，已暂停自动重玩',
      gamePaused: '游戏已暂停，自动操作等待恢复',
      backTo: (place) => `回到原来的${place}`,
      caught: '已收录', target: '目标', replayAt: '重玩点',
      got: (n) => `抓到了${n}！已关闭自动重玩，游戏会接着往下打`,
      gotPick: (n) => `抓到了${n}！`,
      itemAuto: '拿完道具点自动重玩本章', itemLast: (s, n) => `最后一个道具点在第 ${s} 步，还剩 ${n} 步`, itemHere: '这一步是最后一个道具点',
      itemNone: '这一轮没有道具点', itemDone: '这一轮的道具点都拿完了', itemNoRoute: '本章路线没有道具点，不会自动重玩',
      itemPaused: (n) => `连续 ${n} 轮都没有道具点，已暂停自动重玩`,
      types: { wild: '野生', static: '定点', trainer: '训练家', item: '道具', heal: '回复', gym: '道馆' },
      qAuto: '按队列自动抓', qSearch: '搜宝可梦加入队列',
      qEmpty: '在图鉴里点「加入队列」，或在上面搜索',
      qNow: (c) => `现在能抓 · ${c}`, qActive: (c) => `正在抓 · ${c}`,
      qNeed: (w, c) => `要 ${w} · ${c}`, qNeedAt: (w, c, at) => `要 ${w} · ${c} · 预计 ${at} 起`, qNotSoon: '24 小时内条件都不满足',
      qNowhere: '已解锁的地图里抓不到', qRegionLocked: (r) => `还没到过${r}，到了以后才会去抓`, tomorrow: '明天',
      qRate: (n, b) => `约每 ${n} 场战斗遇到一次${b ? '（含果子加成）' : ''}`,
      qHunting: (n, c) => `正在抓${n} · ${c}`, qWaitFront: (n) => `推图中，这一轮打完再去抓${n}`,
      qIdle: '队列里暂时没有能抓的，推最新章节中', qIdleNext: (n, at) => `队列里暂时没有能抓的，推最新章节中；${n}预计 ${at} 起能抓`, qAllDone: '队列都抓完了，推最新章节中',
      qCaptureOff: '游戏的自动捕捉没开，抓不到', qGot: (n, k) => `抓到了${n}！队列还剩 ${k} 只`,
      qGotAll: (n) => `抓到了${n}！队列都抓完了，回去推最新章节`,
      dexAdd: '＋ 加入队列', dexAddBase: '＋ 加入低阶', dexIn: '✓ 已在队列', drag: '按住 ⋮⋮ 拖动排序',
      dexScope: '图鉴范围', dexNational: '全国图鉴', dexCurrent: '当前地区', dexOpen: '已开放地区', dexLocked: '未开放', dexFilter: '收录状态',
      dexAll: '全部', dexMissing: '缺失', dexHeld: '已拥有', dexLost: '曾有现缺', dexNever: '从未收录', dexApart: '在另一台电脑',
      dexType: '属性', dexAllTypes: '全部属性', dexForms: '形态', dexFormsTip: '也列出其他形态', dexSearch: '搜名字或编号',
      dexSummary: (own, all, n) => `已拥有 ${own}/${all} · 列出 ${n} 种`, dexBulk: (n) => `加入可追捕的 ${n} 种`,
      dexTip: '缺失的才能加入队列；升级进化的改抓低阶。赠送、化石、交换等途径只列出来',
      dexVia: (n, how, own) => `抓${n}自己进化（${how}）${own ? `；已有${own}可先进化` : ''}`,
      dexNone: '这个范围内没有符合条件的宝可梦', dexNoRoute: '已开放章节无普通捕捉来源；查看游戏图鉴的特殊途径',
      dexEvolve: (n) => `暂无普通捕捉来源；进化来源：${n}（手动）`,
      dexRoamDone: '游荡神兽已捕获，不能再次追捕', dexWait: '等待条件', dexAdded: (n) => `已加入 ${n} 种缺失精灵；在队列页开启自动抓`,
      dexPrev: '上一页', dexNext: '下一页', dexPage: (n, k) => `第 ${n}/${k} 页`, dexCard: '打开游戏图鉴卡片',
      typeNames: { normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰', fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力', bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精' },
      phenom: '现象', rare: '稀有', phKinds: { grass: '摇晃的草丛', dust: '尘土飞扬', shadow: '掠过的影子', ripple: '水面涟漪' },
      noPhenom: '这一轮没有能出目标的野生现象', qPhenom: (k, c) => `现象 · ${k} · ${c}`,
      tabRoam: '游荡', roamNone: '还没有游荡神兽，打败该地区冠军后出现', roamAllCaught: '游荡神兽都抓到了',
      roamAt: (c, m) => `${c} · 约 ${m} 分钟后换地方`, roamMoving: '正在换地方…', roamHere: '游荡',
      qRoamMoving: (n) => `${n}正在换地方，等它落脚`,
      noTargets: '还没有设目标', qNoneHere: '队列里没有这一章现在能抓的', roamNoneHere: '这一章现在没有游荡神兽',
      roamAway: (n, c) => `${n}现在在${c}`, roamNotRun: (n) => `这一轮路线上没有${n}`,
      atName: (n, s, k) => `${n}在第 ${s} 步，还剩 ${k} 步`, hereName: (n) => `${n}就在这一步`, replayAfter: (s) => `第 ${s} 步后重玩`,
      preview: '遇敌预览', previewHide: '收起', previewShow: '展开', previewUnknown: '无法推算',
      previewTip: '按当前时间、天气和加成推算，条件一变就重算',
      previewEmpty: '后面没有野生或定点遭遇', previewLevel: (n) => `等级 ${n}`,
      drops: '掉落统计', dropsTip: '从开始挂这一章（或清零）起，游戏自己的计数涨了多少；道具包括买的', dropsReset: '清零', dropsNone: '还没有',
      dropsTime: '时长', dropsBattles: '战斗', dropsCaught: '抓到', dropsHatched: '孵化', dropsXp: '经验', dropsMoney: '金钱', dropsItems: '道具',
      dropsRate: (n) => `每小时 ${n}`, dropsShiny: (n) => `异色 ${n}`,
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
      shNextLabel: '下一只野生异色', shToGo: (k) => `还要 ${k} 场`, shOn: (n) => `第 ${n} 场异色正在进行`, shNone: (k) => `往后 ${k} 场野生都没有异色`,
      shEta: (s) => `预计约 ${s}后到`, shPace: (n) => `每小时 ${n} 场`,
      shHM: (h, m) => (h ? `${h} 小时 ${m} 分钟` : `${m} 分钟`),
      shBerryOn: (b, m) => `${b}生效中，还剩 ${m} 分钟`,
      shBerryNow: '现在吃一颗就赶得上', shBerryAt: (n) => `打到第 ${n} 场后吃一颗`, shBerryLasts: '现在这颗撑得到',
      shOnlyBerry: (b) => `${b}生效时才是异色`, shBerryHave: (b, n) => `${b} ×${n}`,
      shOnlyIn: (regs) => `只在${regs.join('、')}是异色`, shOnlyRun: (n, regs) => `第 ${n} 场只在${regs.join('、')}是异色`, shWhenAway: (regs) => `（只在${regs.join('、')}是异色）`,
      shAwayFirst: (n, k, regs) => `更早的第 ${n} 场只在${regs.join('、')}是异色，还要 ${k} 场`, shPickEat: (b) => `到时会为这一场吃一颗${b}`,
      shEat: (b) => `到时自动吃${b}`, shEatTip: (b, k) => `只有${b}生效时才是异色的那一场，到上面说的时候，点游戏「消耗品」里的${b}吃一颗；还不知道速度时，离那场 ${k} 场以内才吃。现在这颗撑得到就不吃`,
      shEatAt: (b, n) => `打到第 ${n} 场后自动吃${b}`, shEatLasts: (b, n) => `现在的${b}撑得到第 ${n} 场`, shEatSoon: (b, n) => `马上为第 ${n} 场吃${b}`,
      shEatNone: (b) => `没有${b}了`, shEatNoBag: () => '回到冒险页面才能吃', shEatFailed: (b, n) => `为第 ${n} 场吃${b}没成功，这一只不再吃`,
      shAhead: (n) => `场之后就是异色 · 第 ${n} 场`, shNextUp: (n) => `下一场就是异色 · 第 ${n} 场`,
      shSeqLabel: '接下来的野生异色', shGap: (k) => `⋯ ${k} 场普通 ⋯`, shAbout: (s) => `约 ${s}后`,
      shCatchBerry: (b) => `要先吃${b}`, shCatchEat: (b) => `到时自动吃${b}`,
      shStepHere: (n, s, k) => (k > 0 ? `第 ${n} 场异色在第 ${s} 步，还剩 ${k} 步` : `第 ${n} 场异色就在这一步`), shNotRun: (n) => `第 ${n} 场异色不在这一轮`, shShiny: '异色',
      shTip: '野生战斗按顺序编号：编号决定是否异色、遇到哪种和那一个球能否抓到。打到一半重开或换章，编号会还回去。',
      shTargets: '异色目标', shSearch: '搜宝可梦设为异色目标', shNoTargets: '还没有异色目标，在上面搜索添加', shOwned: '已有异色',
      shAuto: '异色快到了自动去抓', shAutoTip: (a, b) => `离下一只异色 ${a} 场以内时，先换到能让它落在目标上的那一章守着，算准时机再重开，排在前面的目标优先；那一个球要${b}才抓得住时，到时点游戏「消耗品」里的${b}吃一颗；由游戏的自动捕捉去抓`,
      shCanBe: (n) => `第 ${n} 场能抓到这些`, shCanBeNone: (n) => `第 ${n} 场在还来得及安排的地方抓不到宝可梦`, shWhenBerry: (b) => `（吃${b}后是异色）`,
      shOptWorth: (k) => `值得抓 ${k}`, shOptAll: (k) => `全部 ${k}`, shOptNoWorth: (k) => `这一场抓不到异色目标或攻略推荐的宝可梦，「全部」里还有 ${k} 种`,
      shOptRec: (k, to) => `攻略推荐 #${k}${to ? `，进化成${to}` : ''}`,
      shMissDraw: (n, names) => `第 ${n} 场在${names.join('、')}出没的地方都是别的宝可梦`, shMissRate: (n, names) => `第 ${n} 场在${names.join('、')}所在的地区不是异色`,
      shMissRoam: (n, names) => `${names.join('、')}出没的章节里现在有游荡的宝可梦，第 ${n} 场没法安排过去`, shMissNone: (n, names) => `现在没有道路能遇到${names.join('、')}`,
      shMissBall: (n, names) => `第 ${n} 场能遇到${names.join('、')}，但那一个球抓不住`, shMissLate: (n, names) => `第 ${n} 场已经来不及安排到${names.join('、')}出没的地方`,
      shFresh: (a, b) => (a === b ? `重开后第 ${a} 场野生` : `重开后第 ${a}–${b} 场野生`), shFreshNow: '现在重开正好落在这里',
      shFar: (n, k, a, to) => `第 ${n} 场是异色，还要 ${k} 场；${to != null ? `剩 ${a} 场时去${to}守着` : `剩 ${a} 场以内才开始安排`}`, shFarBerry: (n, k, a, b, to) => `第 ${n} 场吃了${b}是异色，还要 ${k} 场；${to != null ? `剩 ${a} 场时去${to}守着` : `剩 ${a} 场以内才开始安排`}`,
      shChoose: '要这只', shUnchoose: '取消', shChoiceOn: (n) => `这一只异色只为${n}安排，过了这场恢复按目标`, shChoiceOff: '打开上面的「异色快到了自动去抓」才会去安排',
      shChoiceAuto: (n) => `自动选了${n}：这一只异色只为它安排，可以改选或取消`, shPicked: (n) => `选了${n}`, shPickedAuto: (n) => `自动选了${n}`,
      shAutoPick: '没选时自动选一只', shAutoPickTip: (a) => `开着卡异色时，下一只异色在 ${a} 场以内、你没为它选、异色目标也落不到时，在「值得抓」里选攻略推荐名次最高、那一个球抓得住的那只。可以改选；取消后这一只不再自动选`,
      shThisRun: (s) => `本轮第 ${s} 步`, shMorePlaces: (k) => `另有 ${k} 处`, shGotPick: (n) => `抓到了异色${n}！`,
      shStay: (n, s, who) => `第 ${n} 场在本轮第 ${s} 步：${who}`, shMove: (place, who) => `重开到${place}：${who}`,
      shGoWait: (place, who) => `去${place}守着这只异色：${who}`, shWait: (n, k, j, who) => `第 ${n} 场还要 ${k} 场，${j ? `到还差 ${j} 场时重开` : '到下一场就是它时重开'}：${who}`, shKeep: '这一轮的野生打完了，重开本章接着守',
      shReroll: (n, place) => `这只异色是${n}，不是目标；重开到${place}再遇一次`, shHere: (n) => `异色${n}出现了，交给游戏捕捉`,
      shNoWay: (n) => `第 ${n} 场在已解锁的地图里出不了抓得到的目标，照常进行`, shGaveUp: (n, k) => `第 ${n} 场已重开 ${k} 次仍没对上，这一只不再安排`,
      shGot: (n) => `抓到了异色${n}！已从异色目标里移除`, shCapOff: '游戏的自动捕捉没开，异色出现了也不会抓',
      shRecSrc: '「攻略推荐」的名次来自 PokeCatch Online 攻略站的「异色推荐」（作者 EEEEEEEEdison）',
      slWallet: (m, c) => `${m} ₽ · ${c} 币`, slCost: (c) => `每转 ${c} ₽`, slTabCost: (c) => `每转 ${c} ₽ × 倍率`, slSpins: () => '转', slSmall: '小奖', slAfford: (n) => `够转 ${n} 次`, slAffordH: '够转', slReach: '绿色：钱够转到那一次；小奖后面是那一转得的币',
      csSlots: '老虎机', csPachi: '弹珠台',
      pcCounts: (s, b) => `已打 ${s} 发 · 进洞 ${b} 次`, pcTop: '往后进洞的好奖品', pcNext: (n) => `往后 ${n} 次进洞的奖品`,
      pcAt: (n) => `第 ${n} 次进洞`, pcNoTop: (n) => `往后 ${n} 次进洞都没有`, pcStone: '进化石',
      pcTip: '中间的洞有时会留住弹珠，给一件道具；第几次进洞给什么是定好的',
      eggNoSave: '还没读到存档',
      eggInc: '孵化器', eggIncEmpty: '孵化器是空的', eggReady: '可以孵了',
      eggNext: '下一颗', eggNoParent: '培育屋里没有能生蛋的宝可梦', eggFrom: (p) => `${p} 下的蛋`, eggBerry: (n) => `靛莓果加成 ${n} 颗`,
      eggNextShiny: '下一只异色', eggAfterShiny: '再下一只异色', eggToGo: (n) => `再生 ${n} 颗`, eggNone: '暂时没有',
      eggUpcoming: (n) => `接下来 ${n} 颗`, eggShinyCount: (n) => `异色 ${n}`,
      eggShiny: '异色', eggMaybe: '可能异色', eggPending: '待定',
      eggRecord: '记录', eggRecNone: '还没有记录', eggHatched: '累计孵化', eggServer: '服务器开蛋', eggLocal: '本地开蛋',
      eggMatchOf: (a, n) => `${a}/${n} 一致`, eggShinyPair: '异色 预测/实际',
      eggMiss: (p, s) => `预测${p ? '异色' : '普通'}，实际${s ? '异色' : '普通'}`,
      eggLinked: '已绑定账号：异色由服务器决定，这里的标记只是本地预测',
      eggPredOff: '服务器结果和本地算法对不上，异色预测已关闭',
    },
    en: {
      title: 'PokeCatch Tools', tabChapter: 'Chapter', tabQueue: 'Queue', tabDex: 'Dex', tabShiny: 'Shiny', tabEgg: 'Eggs', tabSlots: 'Casino',
      step: (a, b) => `Step ${a}/${b}`, indoor: 'Indoors', clear: 'No weather',
      other: 'Needs another time or weather',
      uncaught: 'Not caught',
      last: (s, n) => `Last target at step ${s}, ${n} to go`, lastHere: 'This is the last target step',
      noneAhead: 'No targets ahead', noneChapter: 'No targets here at this time and weather', noPicks: 'Click a Pokémon below to target it',
      auto: 'Replay the chapter after the targets', extra: 'Keep going for', extraUnit: 'more steps', stepAutoA: 'Replay the chapter after step', stepAutoB: '',
      willReplay: (s) => `This run replays after step ${s}`, restarted: (n) => `${n} automatic moves`,
      special: 'Not tracked in events, leagues, the tower or legend zones',
      loading: 'Waiting for the game…', noHook: 'Could not attach to the game. Reload the page.', paused: 'Several runs in a row had no targets, so auto replay is paused',
      gamePaused: 'Game paused; automatic moves wait until it resumes',
      backTo: (place) => `Going back to ${place}, where you were`,
      caught: 'Caught', target: 'Target', replayAt: 'Replay point',
      got: (n) => `Caught ${n}! Auto replay is off, the run carries on`,
      gotPick: (n) => `Caught ${n}!`,
      itemAuto: 'Replay the chapter after its item steps', itemLast: (s, n) => `Last item step at step ${s}, ${n} to go`, itemHere: 'This is the last item step',
      itemNone: 'No item step on this run', itemDone: 'This run’s item steps are done', itemNoRoute: 'No route here has item steps, so it does not replay',
      itemPaused: (n) => `${n} runs in a row had no item step, so auto replay is paused`,
      types: { wild: 'Wild', static: 'Static', trainer: 'Trainer', item: 'Item', heal: 'Heal', gym: 'Gym' },
      qAuto: 'Hunt the queue automatically', qSearch: 'Search a Pokémon to queue',
      qEmpty: 'Use "Add to queue" in the Pokédex, or search above',
      qNow: (c) => `Catchable now · ${c}`, qActive: (c) => `Hunting · ${c}`,
      qNeed: (w, c) => `Needs ${w} · ${c}`, qNeedAt: (w, c, at) => `Needs ${w} · ${c} · from about ${at}`, qNotSoon: 'Not within the next 24 hours',
      qNowhere: 'Not in any unlocked chapter', qRegionLocked: (r) => `${r} is not open yet; hunted once you get there`, tomorrow: 'tomorrow',
      qRate: (n, b) => `about once every ${n} battles${b ? ', berries included' : ''}`,
      qHunting: (n, c) => `Hunting ${n} · ${c}`, qWaitFront: (n) => `Finishing this run first, then ${n}`,
      qIdle: 'Nothing in the queue is catchable now, pushing the newest chapter', qIdleNext: (n, at) => `Nothing in the queue is catchable now, pushing the newest chapter; ${n} from about ${at}`, qAllDone: 'Queue done, pushing the newest chapter',
      qCaptureOff: "The game's auto capture is off, so nothing gets caught", qGot: (n, k) => `Caught ${n}! ${k} left in the queue`,
      qGotAll: (n) => `Caught ${n}! Queue done, heading back to the newest chapter`,
      dexAdd: '+ Add to queue', dexAddBase: '+ Queue lower form', dexIn: '✓ In queue', drag: 'Drag ⋮⋮ to reorder',
      dexScope: 'Pokédex scope', dexNational: 'National Pokédex', dexCurrent: 'Current region', dexOpen: 'Opened regions', dexLocked: 'not open', dexFilter: 'Status',
      dexAll: 'All', dexMissing: 'Missing', dexHeld: 'Owned', dexLost: 'No longer owned', dexNever: 'Never registered', dexApart: 'In your other PC',
      dexType: 'Type', dexAllTypes: 'All types', dexForms: 'Forms', dexFormsTip: 'List other forms too', dexSearch: 'Search a name or number',
      dexSummary: (own, all, n) => `Owned ${own}/${all} · ${n} listed`, dexBulk: (n) => `Queue ${n} huntable species`,
      dexTip: 'Only missing species can be queued; level-up evolutions hunt the lower form. Gifts, fossils and trades are listed only',
      dexVia: (n, how, own) => `Catch ${n} and evolve it (${how})${own ? `; you already own ${own}` : ''}`,
      dexNone: 'Nothing in this scope matches', dexNoRoute: 'No regular source in opened chapters; check the game Pokédex for special methods',
      dexEvolve: (n) => `No regular source; evolves from ${n} (manual)`,
      dexRoamDone: 'Roamer already caught; cannot hunt it again', dexWait: 'Waiting for conditions', dexAdded: (n) => `${n} missing species queued; enable hunting on the Queue tab`,
      dexPrev: 'Previous', dexNext: 'Next', dexPage: (n, k) => `Page ${n}/${k}`, dexCard: 'Open the game’s Pokédex card',
      typeNames: { normal: 'Normal', fire: 'Fire', water: 'Water', grass: 'Grass', electric: 'Electric', ice: 'Ice', fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug', rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy' },
      phenom: 'Phenomenon', rare: 'Rare', phKinds: { grass: 'Rustling grass', dust: 'Dust cloud', shadow: 'Passing shadow', ripple: 'Rippling water' },
      noPhenom: 'No wild phenomenon in this run can give a target', qPhenom: (k, c) => `Phenomenon · ${k} · ${c}`,
      tabRoam: 'Roam', roamNone: 'No roaming legendaries yet; beat a region’s Champion first', roamAllCaught: 'Every roaming legendary is caught',
      roamAt: (c, m) => `${c} · moves in about ${m} min`, roamMoving: 'Moving…', roamHere: 'Roaming',
      qRoamMoving: (n) => `${n} is moving; waiting for it to land`,
      noTargets: 'No targets yet', qNoneHere: 'Nothing in the queue is catchable in this chapter now', roamNoneHere: 'No roaming legendary in this chapter now',
      roamAway: (n, c) => `${n} is in ${c} now`, roamNotRun: (n) => `${n} is not on this run`,
      atName: (n, s, k) => `${n} at step ${s}, ${k} to go`, hereName: (n) => `${n} is at this step`, replayAfter: (s) => `replays after step ${s}`,
      preview: 'Encounter preview', previewHide: 'Hide', previewShow: 'Show', previewUnknown: 'Unavailable',
      previewTip: 'From the current time, weather and boosts; recalculated as they change',
      previewEmpty: 'No wild or static encounters ahead', previewLevel: (n) => `Lv. ${n}`,
      drops: 'Drops', dropsTip: "What the game's own counters gained since this chapter started here (or a reset); items include bought ones", dropsReset: 'Reset', dropsNone: 'None yet',
      dropsTime: 'Time', dropsBattles: 'Battles', dropsCaught: 'Caught', dropsHatched: 'Hatched', dropsXp: 'EXP', dropsMoney: 'Money', dropsItems: 'Items',
      dropsRate: (n) => `${n} an hour`, dropsShiny: (n) => `${n} shiny`,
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
      shAwayFirst: (n, k, regs) => `Battle ${n} comes first, shiny only in ${regs.join(', ')}; ${k} to go`, shPickEat: (b) => `A ${b} is eaten for this battle in time`,
      shEat: (b) => `Eat a ${b} when it's time`, shEatTip: (b, k) => `For a battle only the ${b} makes shiny, taps the ${b} in the game's Consumables box at the time shown above; before your pace is known, within ${k} battles of it. Not while the active one lasts`,
      shEatAt: (b, n) => `eats a ${b} after battle ${n}`, shEatLasts: (b, n) => `the active ${b} lasts until battle ${n}`, shEatSoon: (b, n) => `eating a ${b} for battle ${n}`,
      shEatNone: (b) => `no ${b} left`, shEatNoBag: () => 'eats on the Adventure screen', shEatFailed: (b, n) => `eating a ${b} for battle ${n} did not work; not trying again for it`,
      shAhead: (n) => `wild battles to go · shiny battle ${n}`, shNextUp: (n) => `The next wild battle is shiny · battle ${n}`,
      shSeqLabel: 'Wild shinies ahead', shGap: (k) => `⋯ ${k} ordinary ⋯`, shAbout: (s) => `in about ${s}`,
      shCatchBerry: (b) => `needs a ${b} first`, shCatchEat: (b) => `eats a ${b} in time`,
      shStepHere: (n, s, k) => (k > 0 ? `Shiny battle ${n} at step ${s}, ${k} to go` : `Shiny battle ${n} is at this step`), shNotRun: (n) => `Shiny battle ${n} is not on this run`, shShiny: 'Shiny',
      shTip: 'Wild battles are numbered in order: the number fixes shiny or not, the species and whether the one ball lands. Leaving mid-battle hands the number back.',
      shTargets: 'Shiny targets', shSearch: 'Search a Pokémon to target its shiny', shNoTargets: 'No shiny targets yet; search above to add one', shOwned: 'shiny owned',
      shAuto: 'Go catch it when a shiny is near', shAutoTip: (a, b) => `Within ${a} wild battles of the next shiny, moves to the chapter where it can land on a target and waits there, then restarts at the right moment, earlier targets first; when the one ball needs a ${b}, taps the ${b} in the game's Consumables box in time; the game's auto capture catches it`,
      shCanBe: (n) => `What battle ${n} can catch`, shCanBeNone: (n) => `Battle ${n} catches nothing anywhere still in reach`, shWhenBerry: (b) => ` (shiny once a ${b} is eaten)`,
      shOptWorth: (k) => `Worth it ${k}`, shOptAll: (k) => `All ${k}`, shOptNoWorth: (k) => `No shiny target or guide pick can be caught at this battle; All has ${k}`,
      shOptRec: (k, to) => `Guide #${k}${to ? `, evolves into ${to}` : ''}`,
      shMissDraw: (n, names) => `Where ${names.join(', ')} can be met, battle ${n} is another Pokémon`, shMissRate: (n, names) => `Battle ${n} is no shiny in the region of ${names.join(', ')}`,
      shMissRoam: (n, names) => `A roaming Pokémon is in the chapters with ${names.join(', ')} now, so battle ${n} cannot be steered there`, shMissNone: (n, names) => `No route gives ${names.join(', ')} right now`,
      shMissBall: (n, names) => `Battle ${n} can meet ${names.join(', ')}, but its one ball does not hold`, shMissLate: (n, names) => `Battle ${n} is too close to steer to where ${names.join(', ')} can be met`,
      shFresh: (a, b) => (a === b ? `wild battle ${a} after a restart` : `wild battles ${a}–${b} after a restart`), shFreshNow: 'a restart now lands it here',
      shFar: (n, k, a, to) => `Battle ${n} is shiny, ${k} to go; ${to != null ? `moving to ${to} within ${a}` : `steering starts within ${a}`}`, shFarBerry: (n, k, a, b, to) => `Battle ${n} is shiny with a ${b}, ${k} to go; ${to != null ? `moving to ${to} within ${a}` : `steering starts within ${a}`}`,
      shChoose: 'This one', shUnchoose: 'Cancel', shChoiceOn: (n) => `This shiny is steered for ${n} alone; your targets take over after it`, shChoiceOff: 'Turn on Go catch it when a shiny is near above to steer for it',
      shChoiceAuto: (n) => `Picked ${n} for you: this shiny is steered for it alone; change or cancel it`, shPicked: (n) => `Picked: ${n}`, shPickedAuto: (n) => `Picked for you: ${n}`,
      shAutoPick: 'Pick one when I have not', shAutoPickTip: (a) => `With steering on, when the next shiny is within ${a} wild battles, has no pick and lands on no target, picks the best-ranked guide recommendation in Worth it whose one ball holds. Change it, or cancel it and that shiny gets no automatic pick`,
      shThisRun: (s) => `step ${s} of this run`, shMorePlaces: (k) => `${k} more place${k > 1 ? 's' : ''}`, shGotPick: (n) => `Caught a shiny ${n}!`,
      shStay: (n, s, who) => `Battle ${n} lands on step ${s} of this run: ${who}`, shMove: (place, who) => `Restarting at ${place}: ${who}`,
      shGoWait: (place, who) => `Moving to ${place} to wait for the shiny: ${who}`, shWait: (n, k, j, who) => `Battle ${n} in ${k}; ${j ? `restarting when ${j} remain` : 'restarting right before it'}: ${who}`, shKeep: "This run's wild battles are done; restarting the chapter to keep waiting",
      shReroll: (n, place) => `This shiny is ${n}, not a target; restarting at ${place} to meet it again`, shHere: (n) => `A shiny ${n} is here; the game's capture takes over`,
      shNoWay: (n) => `Battle ${n} gives no catchable target in any unlocked chapter; the run carries on`, shGaveUp: (n, k) => `Battle ${n} still missed after ${k} restarts; leaving this one`,
      shGot: (n) => `Caught a shiny ${n}! Removed from the shiny targets`, shCapOff: "The game's auto capture is off, so a shiny would not be caught",
      shRecSrc: "Guide ranks come from the PokeCatch Online guide's shiny priority page (by EEEEEEEEdison)",
      slWallet: (m, c) => `${m} ₽ · ${c} coins`, slCost: (c) => `${c} ₽/spin`, slTabCost: (c) => `${c} ₽ × bet per spin`, slSpins: (n) => (n === 1 ? 'spin' : 'spins'), slSmall: 'Small', slAfford: (n) => `can afford ${n}`, slAffordH: 'Afford', slReach: 'Green: your money lasts until that spin. Small: the coins that spin pays',
      csSlots: 'Slots', csPachi: 'Pachinko',
      pcCounts: (s, b) => `${s} shots · ${b} kept`, pcTop: 'Good items from the middle hole', pcNext: (n) => `The hole's next ${n} items`,
      pcAt: (n) => `${ordinal(n)} ball it keeps`, pcNoTop: (n) => `none in the next ${n} balls it keeps`, pcStone: 'Evolution stone',
      pcTip: 'The middle hole sometimes keeps a ball and gives an item; which item each kept ball gives is fixed in advance',
      eggNoSave: 'No save yet',
      eggInc: 'Incubator', eggIncEmpty: 'Incubator is empty', eggReady: 'Ready',
      eggNext: 'Next egg', eggNoParent: 'Nothing here can breed', eggFrom: (p) => `from ${p}`, eggBerry: (n) => `Belue ×2: ${n} left`,
      eggNextShiny: 'Next shiny', eggAfterShiny: 'Shiny after that', eggToGo: (n) => `${n} to go`, eggNone: 'None soon',
      eggUpcoming: (n) => `Next ${n}`, eggShinyCount: (n) => `${n} shiny`,
      eggShiny: 'Shiny', eggMaybe: 'Shiny?', eggPending: 'Pending',
      eggRecord: 'Record', eggRecNone: 'Nothing yet', eggHatched: 'Hatched', eggServer: 'Server hatches', eggLocal: 'Local hatches',
      eggMatchOf: (a, n) => `${a}/${n} match`, eggShinyPair: 'Shiny guessed/got',
      eggMiss: (p, s) => `guessed ${p ? 'shiny' : 'normal'}, got ${s ? 'shiny' : 'normal'}`,
      eggLinked: 'Linked account: the server decides shiny; marks here are local guesses',
      eggPredOff: "Server results don't match the formula; shiny guesses are off",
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
  let tab = oneOf(store.get('tab', 'chapter'), ['chapter', 'queue', 'dex', 'roam', 'shiny', 'eggs', 'slots'], 'chapter');
  let picks = new Set(idList(store.get('picks', [])));
  let queue = queueList(store.get('queue', []));
  // Target, item and step replays are exclusive switches; a saved pair keeps the item one, then the step one
  let itemAuto = store.get('itemAuto', false) === true;
  let stepAuto = store.get('stepAuto', false) === true && !itemAuto;
  let auto = store.get('auto', false) === true && !itemAuto && !stepAuto;
  let qauto = store.get('qauto', false) === true;
  // The step a step replay restarts after, before the extra steps
  let stepAt = clampStep(store.get('stepAt', 5), 5);
  let extraMin = clampExtra(store.get('extraMin', 0), 0);
  let extraMax = clampExtra(store.get('extraMax', 2), 2);
  let previewOpen = store.get('previewOpen', true) !== false;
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
  let casinoView = oneOf(store.get('casinoView', 'slots'), ['slots', 'pachi'], 'slots');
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
  // ---------- Berry buffs (game v0.5.212) ----------
  // The game keeps one buff per family in S.buffs[family] = { key, until, side }, working while `until` is ahead of its
  // clock. One eaten on the side an unfinished link leaves from (side "from") does nothing in the region the link
  // opened. A wild draw weighs a species by the rare berry when its tier is rare, and by the Pokédex berry while the
  // species is not registered in that region's Pokédex. Read only: nothing here eats or changes a buff.
  function berryMult(family, reg) {
    try {
      const G = NS.Game, b = G.S.buffs?.[family], berry = b && NS.CONFIG?.BUFF_BERRIES?.[b.key];
      if (!berry || !(b.until > G.now())) return 1;
      if (b.side === 'from' && G.S.link && G.homeKey(reg ?? curRegion()) === G.S.link.to) return 1;
      return +berry.mult > 1 ? +berry.mult : 1;
    } catch { return 1; }
  }
  const berryLeft = (family, reg) => { try { return berryMult(family, reg) > 1 ? Math.max(0, NS.Game.S.buffs[family].until - NS.Game.now()) : 0; } catch { return 0; } };
  const homeOf = (reg) => { try { return NS.Game.homeKey(reg) ?? reg; } catch { return reg; } };
  const berryOn = (reg) => berryMult('rare', reg) > 1 || berryMult('dex', reg) > 1;
  function boostOf(id, reg) {
    let rare = false;
    try { rare = NS.Game.tierOf(id)?.key === 'rare'; } catch {}
    return (rare ? berryMult('rare', reg) : 1) * (regCaught(id, homeOf(reg)) ? 1 : berryMult('dex', reg));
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
  // encounter still waits for (req). st marks a spot only a fixed encounter gives, with its chance per run.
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

  // ---------- Read-only encounter forecast (game v0.5.212) ----------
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
    const entries = chain.map((id, i) => ({ id, p: odds[i] * (boosted ? previewBoost(id, ch) : 1) }));
    const total = entries.reduce((n, e) => n + e.p, 0);
    return entries.map((e) => ({ id: e.id, p: e.p / total }));
  }
  // The berry weight a species drawn in the chapter's region gets
  const previewBoost = (id, ch) => boostOf(id, regionOfCh(ch));
  function previewBoostPool(pool, ch) {
    if (!berryOn(regionOfCh(ch))) return pool;
    return pool.map((e) => ({ ...e, w: e.w * previewStages(e.id, e.max, ch, false)
      .reduce((n, s) => n + s.p * previewBoost(s.id, ch), 0) }));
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
  function encounterPreview() {
    const adv = ADV();
    if (!adv || special(adv)) return [];
    const nodes = adv.nodes || [], rows = [], numbers = new Map(numberedAhead(adv).map((x) => [x.i, x.n]));
    for (let i = Math.max(0, adv.node | 0); i < nodes.length; i++) {
      const node = nodes[i];
      if (!CATCH_TYPES.has(node.type)) continue;
      let result;
      const enemy = i === adv.node && adv.battle?.enemies?.[0];
      if (enemy) result = { kind: 'known', level: enemy.level, entries: [{ id: enemy.id, p: 1 }], shiny: !!enemy.shiny };
      else if (node.type === 'static') result = { kind: 'known', level: node.level, entries: [{ id: node.id, p: 1 }] };
      else if (!node.event && node.roamer && roamFree(node.roamer)) result = { kind: 'known', entries: [{ id: node.roamer, p: 1 }] };
      else {
        const n = numbers.get(i);
        try { result = { ...previewWild(node, adv.chapter, n), n }; }
        catch { result = { kind: 'unknown', entries: [], n }; }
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
        qauto = true; store.set('qauto', true);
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
    const best = spots.reduce((a, b) => !a || spotRate(b) > spotRate(a) ? b : a, null);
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
  const rateText = (s) => { const r = spotRate(s); return r > 0 ? ' · ' + T().qRate(Math.max(1, Math.round(1 / r)), !s.st && !s.ph && berryOn(regionOfCh(s.ch))) : ''; };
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
  // A chapter switch replays the chapter in front of it, and steering and the queue move elsewhere for their own ends.
  // Left there, the switch would replay that chapter from then on, its run never ending for the game's ↻ loop to take
  // you back. So the chapter they left is kept: { ch, to, runs, sw, who }, to being where you are while away. It follows
  // their moves and the game moving on at the end of a run (adv.runs counts those, a move by hand does not). Once
  // steering lets go and the queue is off, the move back comes first, out of a legend zone the queue went into too.
  // Steering on its own also goes back; the queue on its own picks its chapters and keeps none. A move by hand, or a
  // chapter switch turned on or off, drops it: the switches work where you are.
  let landHome = store.get('landHome', null);
  const chapterSwitch = () => (itemAuto ? 'items' : stepAuto ? 'steps' : auto ? 'chapter' : null);
  const homeWho = () => !!landHome && Number.isInteger(landHome.ch) && landHome.who === trainerKey();
  const homeOwned = () => (landHome.sw ?? null) === chapterSwitch() && !!(landHome.sw || shinyAuto);
  const homeDue = () => homeWho() && homeOwned() && !qauto && ADV()?.chapter === landHome.to;
  function setHome(h) {
    landHome = h;
    if (h) store.set('landHome', h); else store.del('landHome');
  }
  // After a move steering or the queue made from chapter `from`: to another chapter, or into a legend zone, which
  // keeps its chapter. A chain of moves keeps the first chapter left.
  function noteHome(from, mode) {
    const adv = ADV(), zone = !!adv.zone, sw = chapterSwitch();
    if (adv.chapter === from && !zone) return;
    if (mode === 'queue' && !sw) { setHome(null); return; }
    const ch = homeWho() && landHome.to === from ? landHome.ch : from;
    setHome(ch === adv.chapter && !zone ? null : { ch, to: adv.chapter, runs: adv.runs | 0, sw, who: trainerKey() });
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

  // ---------- Wild shinies (game v0.5.212) ----------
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
  // The wild shinies ahead up to the SHINY_LIST-th at the base rate, with every battle in between that the strongest
  // shiny berry makes shiny: under the base rate a battle is shiny whatever the berries, under base × berry only while
  // one is active. A scan carries on as the save moves, and starts over when a number is handed back or for another
  // trainer; one is kept for each rate.
  const SHINY_LIST = 3, SHINY_TURNS = 6;   // the base-rate shinies listed; the most shinies offered to pick for
  const shinyRuns = new Map();
  function shinyAhead(w, base, wide) {
    if (!(base > 0) || !Number.isInteger(w)) return [];
    const key = `${trainerKey()}|${base}|${wide}`;
    let run = shinyRuns.get(key);
    if (!run || w < run.from) {
      if (shinyRuns.size >= 8) shinyRuns.clear();
      run = { from: w, end: w, hits: [] };
      shinyRuns.set(key, run);
    }
    run.from = w;
    run.hits = run.hits.filter((h) => h.n >= w);
    let plain = run.hits.filter((h) => h.plain).length;
    for (let k = Math.max(run.end, w); plain < SHINY_LIST && k < w + SHINY_SCAN; k++) {
      const roll = NS.Game.fixedRoll('wild', k);
      if (roll < wide) { run.hits.push({ n: k, plain: roll < base }); if (roll < base) plain++; }
      run.end = k + 1;
    }
    let seen = 0;
    return run.hits.filter((h) => seen < SHINY_LIST && (!h.plain || ++seen));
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
  // plan for), and the next shinies shiny only in another opened region (away)
  function shinyForecast() {
    const adv = ADV(), reg = curRegion(), w = wildNext(), base = shinyBase(reg), mult = berryMult('shiny', reg), b = adv.battle;
    const live = !special(adv) && b?.kind === 'wild' && Number.isInteger(b.wk) && b.enemies?.[0]?.shiny ? { n: b.wk, id: b.enemies[0].id } : null;
    const top = topBerry('shiny'), any = Math.max(0, ...openRegions().map(shinyRate));
    return {
      w, base, live, top, now: nextShiny(w, Math.min(1, base * mult)), active: mult > 1 ? berryKey('shiny') : null, left: berryLeft('shiny', reg),
      ahead: shinyAhead(w, base, Math.min(1, base * Math.max(mult, top ? +top[1].mult || 1 : 1))),
      away: any > shinyRate(reg) ? shinyAhead(w, any, any).filter((h) => !shinyAt(h.n, reg)).map((h) => ({ n: h.n, plain: true, away: shinyElsewhere(h.n) || [] })) : [],
    };
  }
  // When to eat the strongest shiny berry for battle h, which only a berry makes shiny. The active berry covers it when it
  // makes that battle shiny and, at the recent pace, lasts until then. Otherwise eat late, so the berry's time runs on
  // past h: once h is BERRY_LEAD minutes away at the recent pace but no fewer than BERRY_NEAR battles, and never earlier
  // than a berry eaten then lasts with a tenth to spare; within BERRY_BLIND battles while no pace is known. Another of
  // the same berry adds its time to the active one.
  const BERRY_BLIND = 5, BERRY_LEAD = 5, BERRY_NEAR = 3;
  function berryWhen(h, f, pace) {
    const k = h.n - f.w, full = Math.floor(pace * (+NS.CONFIG?.BUFF_MIN || 60) / 60 * 0.9);
    const span = pace ? Math.min(full, Math.max(BERRY_NEAR, Math.ceil(pace * BERRY_LEAD / 60))) : BERRY_BLIND;
    const covered = shinyAt(h.n, curRegion()) && (!pace || f.left >= k / pace * HOUR);
    return { n: h.n, covered, now: !covered && k <= span, at: h.n - span };
  }
  // A battle only a shiny berry makes shiny gets a berry eaten for it with the berry switch on, or when you picked for it
  // with steering on
  const berryFor = (n) => berryAuto || (shinyAuto && choiceFor(n) != null);
  // The shiny that steering and the where list plan for: the next one at the rate now, here or only in another opened
  // region, or, with a berry held, the first battle ahead only the strongest shiny berry makes shiny that gets one eaten
  // for it (berryFor) when it comes first, at the berry's rate, since one is eaten before it comes
  function landNext() {
    const f = shinyForecast(), reg = curRegion(), away = f.away[0]?.n ?? null;
    const now = f.now == null || (away != null && away < f.now) ? away : f.now;
    const h = f.top ? f.ahead.find((x) => !x.plain && !shinyAt(x.n, reg) && berryFor(x.n)) : null;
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
  const landIds = (n) => { const id = choiceFor(n); return id ? new Set([id]) : shinyPicks; };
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
  // Steering eats the strongest capture berry for a shiny whose one ball needs it: with its switch on and one held
  const landEats = () => { try { const top = topBerry('capture'); return shinyAuto && !!top && +NS.Game.itemCount(top[0]) > 0; } catch { return false; } };
  // Whether the one ball after battle n catches a species: with the capture berry it meets (ok), only after the
  // strongest capture berry (berry), and whether steering eats that one for it (eat)
  function catchOdds(id, n, reg, eat = landEats()) {
    const need = catchNeed(n), top = topBerry('capture'), ok = catchChance(id, captureAt(n, reg)) > need;
    const berry = !ok && top && catchChance(id, top[1].mult) > need ? top[0] : null;
    return { ok, berry, eat: !!berry && eat };
  }
  // What battle n gives on a node: its draw, each species with catchOdds, a veiled one caught by nothing; and in it the
  // species steering goes for (hits). p adds up those caught, with the berry steering eats.
  function landOdds(node, ch, n) {
    let r = null;
    try { r = previewWild(node, ch, n); } catch {}
    if (!r?.entries?.length) return { p: 0, hits: [], entries: [] };
    const reg = regionOfCh(ch), ids = landIds(n), eat = landEats();
    const entries = r.entries.map((e) => (veiledOn(node, e.id) ? { ...e, ok: false, berry: null, eat: false, veiled: true } : { ...e, ...catchOdds(e.id, n, reg, eat) }));
    const hits = entries.filter((e) => ids.has(e.id) && !e.veiled);
    return { p: hits.reduce((s, e) => s + (e.ok || e.eat ? e.p : 0), 0), hits, entries };
  }
  // A chapter's wild battles in the order a run built now numbers them: each route step on now, once per wild Pokémon
  function freshWilds(ch) {
    const c = NS.STORY.CHAPTERS[ch], out = [];
    if (!c || c.league) return out;
    const routes = (c.steps || []).filter((s) => s.kind === 'route');
    routes.forEach((step, i) => { if (!stepWhen(step).length) for (let k = 0; k < (+step.wild || 0); k++) out.push({ step, i, len: routes.length }); });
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
  let landCache = { key: '', map: new Map() };
  function landOddsAt(ch, at, n) {
    let key = '';
    try { key = [n, Math.floor(Date.now() / 60000), NS.DAYTIME?.phase?.().key, JSON.stringify(NS.Game.S.buffs || {}), [...landIds(n)].join(), landEats()].join('|'); } catch {}
    if (landCache.key !== key) landCache = { key, map: new Map() };
    const k = ch + ':' + at.i;
    if (!landCache.map.has(k)) landCache.map.set(k, landOdds(routeNode(ch, at), ch, n));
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
    const n = next.n, ids = landIds(n);
    if (!ids.size) return null;
    const plan = { n, w, live, ids, berry: next.berry, far: n - w > LAND_AHEAD, stay: null, move: null, later: null, goal: new Set(ids) };
    const at = live || plan.far ? null : numberedAhead(adv).find((x) => x.n === n);
    if (at && shinyAt(n, regionOfCh(adv.chapter), next.mult)) plan.stay = { i: at.i, ...landOdds(adv.nodes[at.i], adv.chapter, n) };
    // A move now puts the shiny at index d of the fresh run, a restart once j battles are left at index j
    const d = n - wildAfterMove(), moves = [], later = [];
    for (const ch of landChapters(ids)) {
      if (!shinyAt(n, regionOfCh(ch), next.mult)) continue;
      const list = freshWilds(ch);
      for (let j = Math.min(d, list.length - 1); j >= 0; j--) {
        const o = landOddsAt(ch, list[j], n);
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
    catchState = null;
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
    const plan = landPlan();
    if (!plan) return;
    if (landRun.n !== plan.n) landRun = { n: plan.n, moves: 0 };
    if (plan.far) {
      const to = plan.later && plan.later.ch !== adv.chapter ? placeName(plan.later.ch) : null;
      status = plan.berry ? t.shFarBerry(plan.n, plan.n - plan.w, LAND_AHEAD, itemName(plan.berry), to) : t.shFar(plan.n, plan.n - plan.w, LAND_AHEAD, to);
      return;
    }
    if (ADV().capture?.on === false) { status = t.shCapOff; return; }
    if (landRun.moves >= LAND_TRIES) { status = t.shGaveUp(plan.n, landRun.moves); return; }
    const a = landAct(plan);
    if (a.kind === 'none') { status = t.shNoWay(plan.n); return; }
    landing = plan;
    try { catchTick(plan, a.o); } catch { catchState = null; }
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
  // Picking a species from what a shiny can be steers for it alone with that shiny; picking it again cancels it
  function chooseShiny(id, n) {
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(n) || n < 0) return;
    const who = trainerKey();
    setChoice(n, choiceFor(n) !== id ? { n, id, who } : shinyAutoPick ? { n, id: 0, who } : null);
    if (landRun.n === n) landRun = { n: -1, moves: 0 };
    cancelQueued();
    tick(true);
  }
  // With the switch on, the next shiny within LAND_AHEAD battles that has no pick and lands on no target gets one: of
  // what it can be in reach whose one ball holds, or holds after a capture berry in the bag, the guide's best-ranked
  // recommendation. It stays while it stays in reach; you can change or cancel it.
  function autoChoose() {
    const next = shinyAutoPick ? landNext() : null;
    if (!next || next.n - wildNext() > LAND_AHEAD) return;
    const c = choiceAt(next.n);
    if (c && !c.auto) return;
    const r = shinyRows(next.n, next.mult), can = r.rows.filter((o) => o.ok || o.eat);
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
    const f = shinyForecast(), h = f.top && f.ahead.find((x) => !x.plain && berryFor(x.n));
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
    const k = plan.n - plan.w, pace = pacePerHour(), full = Math.floor(pace * (+NS.CONFIG?.BUFF_MIN || 60) / 60 * 0.9);
    const span = pace ? Math.min(full, Math.max(BERRY_NEAR, Math.ceil(pace * BERRY_LEAD / 60))) : BERRY_BLIND;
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
  // Every species battle n can be where steering can still put it: on this run, or on a fresh run of any chapter steering
  // uses, at a step a restart can still give n (reach). Each species keeps its best place: in reach, the one ball holding,
  // then the larger share; places counts those in reach.
  function shinyOptions(n, mult = 1) {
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
    if (at && shinyAt(n, regionOfCh(adv.chapter), mult)) add(landOdds(adv.nodes[at.i], adv.chapter, n), { ch: adv.chapter, stay: at.i, reach: true });
    for (const ch of landChapters(null)) {
      if (!shinyAt(n, regionOfCh(ch), mult)) continue;
      const list = freshWilds(ch);
      list.forEach((w, k) => {
        if (k && list[k - 1].step === w.step) return;
        let to = k;
        while (list[to + 1]?.step === w.step) to++;
        add(landOddsAt(ch, w, n), { ch, step: w.step, from: k, to, reach: k <= d });
      });
    }
    return [...out.values()];
  }
  // What a battle can be, one row per evolution line: the stage to catch (in reach, the one ball holding, the larger
  // share, then the lower stage), with the line's target number and its best guide recommendation
  function shinyLines(opts) {
    const score = (x) => (x.reach ? 4 : 0) + (x.ok ? 2 : x.berry ? 1 : 0);
    const best = new Map(), target = new Map(), rec = new Map();
    for (const o of opts) {
      const base = lineBase(o.id), b = best.get(base);
      if (!b || score(o) > score(b) || (score(o) === score(b) && (o.p > b.p + 1e-9 || (o.p > b.p - 1e-9 && lineDepth(o.id) < lineDepth(b.id))))) best.set(base, { ...o, base });
    }
    [...shinyPicks].forEach((id, i) => { const b = lineBase(id); if (!target.has(b)) target.set(b, i); });
    try { for (const r of shinyRecs()) { const b = lineBase(r.target); if (!rec.has(b)) rec.set(b, r); } } catch {}
    return [...best.values()].map((x) => ({ ...x, target: target.has(x.base) ? target.get(x.base) : null, rec: rec.get(x.base) || null }));
  }
  // The rows of what battle n can catch: those worth catching (the pick, the targets in order, then the guide's
  // recommendations by rank) or, with all, every line after them; with both counts
  function shinyRows(n, mult = 1, all = false) {
    const opts = shinyOptions(n, mult), id = choiceFor(n), pick = id == null ? null : lineBase(id);
    const lines = shinyLines(opts.filter((o) => o.reach && (o.ok || o.berry)));
    const worth = lines.filter((x) => x.target != null || x.rec || x.base === pick);
    const rows = (all ? lines : worth).sort((a, b) => (b.base === pick) - (a.base === pick)
      || (a.target ?? 1e9) - (b.target ?? 1e9) || (a.rec?.rank ?? 1e9) - (b.rec?.rank ?? 1e9)
      || shinyOwned(a.id) - shinyOwned(b.id) || b.ok - a.ok || b.p - a.p || a.id - b.id);
    return { rows, opts, worth: worth.length, all: lines.length, pick };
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
  // The PokeCatch Online guide's shiny priority (EEEEEEEEdison/pokecatch-online-guide: the "start/shiny" scores of
  // docs/.vitepress/data/marginal-axis.json at 7c6b083, in the order its shiny page ranks them), as national number and
  // combined score, best first. Its page lists at most the first SHINY_GUIDE_TOP.
  const SHINY_GUIDE = '289:100 445:87 589:69 609:68 530:65 464:64 409:64 635:62 526:60 373:60 248:59 598:58 103:55 475:54 637:53 214:52 473:52 534:52 628:51 376:51 623:49 130:48 31:46 471:44 68:44 80:44 212:43 561:43 462:42 149:41 59:41 465:40 45:38 620:36 348:36 169:35 389:35 286:34 62:34 503:34 321:34 579:34 134:34 606:33 297:33 196:32 539:32 282:32 521:31 625:29 549:29 518:29 369:28 567:27 442:27 395:26 3:26 461:26 448:25 626:25 47903:25 556:24 6:24 430:24 476:23 365:23 332:23 106:23 450:23 500:23 42301:22 435:22 398:22 470:22 181:22 76:21 423:21 272:21 142:21 555:20 584:20 192:20 85:20 18:20 560:20 65:20 359:20 254:19 210:19 407:19 553:19 354:19 227:19 185:19 477:19 136:19 615:19 131:18 257:18 47904:18 614:17 47905:17 368:17 124:17 565:17 208:17 334:16 537:16 139:16 630:16 135:16 472:16 601:16 49:16 260:16 230:16 632:16 545:16 107:15 89:15 143:15 631:15 581:15 279:15 612:15 26:15 122:15 460:15 469:15 154:15 302:15 468:15 306:14 336:14 199:14 182:14 127:14 160:14 275:14 232:14 358:14 538:14 467:14 101:14 203:14 319:14 337:14 219:14 416:14 91:14 323:14 454:14 9:14 36:14 229:14 303:14 593:13 514:13 22:13 621:13 310:13 591:13 28:13 452:13 330:13 455:13 497:13 604:13 437:13 340:13 224:13 189:13 73:13 178:13 171:13 576:13 226:12 618:12 99:12 405:12 528:12 350:12 508:12 392:12 478:12 141:12 78:12 338:12 466:12 411:12 24:12 291:12 419:12 569:12 51:11 47:11 523:11 342:11 237:11 47901:11 550:11 357:11 413:11 284:11 510:11 474:11 34:11 558:11 205:10 571:10 87:10 563:10 55:10 41302:10 157:10 38:10 344:10 457:10 71:10 97:10 197:10 57:10 110:10 225:10 168:10 596:10 326:10 362:10 335:10 164:10 12:10 421:10 128:10 217:10 211:9 587:9 346:9 47902:9 241:9 542:9 233:9 512:9 352:9 35101:9 115:9 324:9 195:9 586:9 58601:9 58602:9 58603:9 400:8 20:8 479:8 262:8 83:8 121:8 367:8 234:8 94:8 402:8 40:8 132:8 295:8 441:8 414:8 573:7 184:7 428:7 463:7 429:7 35102:7 312:7 426:7 314:7 267:7 617:7 202:6 15:6 516:6 301:6 105:6 313:6 547:6 162:6 308:6 119:6 277:6 186:6 269:5 317:5 206:5 137:5 424:5 417:4 505:4 222:4 53:4 35103:4 351:4 292:4 370:4 594:3 327:3 531:3 264:3 311:3 213:3 432:2 242:2 41301:1 166:1 235:1';
  const SHINY_GUIDE_TOP = 100, SHINY_REC = 10;   // the guide's longest list; rows a page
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

  // ---------- Game Corner slots (game v0.5.212) ----------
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

  // ---------- Game Corner pachinko (game v0.5.212) ----------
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

  // ---------- Drop stats (game v0.5.212) ----------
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

  // ---------- Eggs (game v0.5.212) ----------
  // Read-only daycare forecast (was Egg Stargazing). Egg #k is shiny when fixedRoll('egg', k) < rate;
  // fixedRoll('egg', k, 1) picks the laying parent. Tables are the game's PENSION config.
  const EGG_DITTO = 132;
  const EGG_BASE = 1 / 512;     // base shiny rate
  const EGG_PARENT = 1 / 16;    // the laying parent is shiny (including a second Ditto)
  const EGG_PARENT_OLD = 0.1;   // eggs laid by older game versions
  const EGG_BERRY = 2;          // Ditto ate a Belue Berry: rate x2
  const EGG_NO_EGG = new Set([137, 233, 474, 442, 479, 47901, 47902, 47903, 47904, 47905, 556]);
  // v0.5.212 QUEST_EGG exceptions, keyed by the HABITATS quest recorded in adv.gifts.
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
    // Rows are shown in the panel: drop anything another script could have written malformed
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
  function eggCheckSamples(st) {
    const log = eggLoadCheck();
    const mine = log.by[st.me] || (log.by[st.me] = {});
    let added = 0, local = 0, localOk = 0;
    for (const m of eggHatchedMons(st.save)) {
      const pred = st.roll(m.ek) < eggRateOf(m.esp, m.ebx);
      if (!Number.isInteger(m.es)) { local++; if (pred === !!m.shiny) localOk++; continue; }
      if (typeof m.uid !== 'string' || mine[m.uid]) continue;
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
    const list = Object.values(mine);
    return {
      n: list.length, diff: list.filter((r) => r.p !== r.s).sort((a, b) => a.at - b.at),
      predShiny: list.filter((r) => r.p).length, shiny: list.filter((r) => r.s).length, local, localOk,
    };
  }

  // Plain data for the Eggs tab; null without a save. Shiny fields: true/false, or null when unknown
  // (a linked egg the server has not settled, or predictions off because the server disagreed).
  function eggView() {
    const st = eggRead();
    if (!st) return null;
    const chk = eggCheckSamples(st);
    const predOff = st.server && chk.diff.length > 0;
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
      record: {
        n: chk.n, matches: chk.n - chk.diff.length, predShiny: chk.predShiny, shiny: chk.shiny, local: chk.local, localOk: chk.localOk,
        mismatches: chk.diff.map((r) => ({ k: r.k, id: eggIsId(r.id) ? r.id : null, p: !!r.p, s: !!r.s, at: r.at })),
      },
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
  const spr = (id, w = 30, h = 26, shiny = false) => (Number.isInteger(+id) && +id > 0 ? `<img data-spr="assets/pokemon/${shiny ? 'shiny/' : ''}${+id}.png" data-w="${w}" data-h="${h}" alt="">` : '');

  // ---------- UI ----------
  const ICON = { ball: 'assets/items/poke-ball.png' };
  // Tab icons: 24-unit line drawings in the text colour
  const TAB_ICON = {
    chapter: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z"/><path d="M9 4v14M15 6v14"/>',
    queue: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="17.5" r="1.1"/>',
    dex: '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><circle cx="9.5" cy="8.5" r="2.2"/><path d="M8.5 14h7M8.5 17h4.5"/>',
    roam: '<circle cx="12" cy="12" r="8.5"/><path d="m15.6 8.4-2.3 4.9-4.9 2.3 2.3-4.9z"/>',
    shiny: '<path d="M11 3.5 12.9 9l5.6 1.9-5.6 1.9L11 18.4l-1.9-5.6-5.6-1.9L9.1 9z"/><path d="M18.5 15.5 19.2 17.3l1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    eggs: '<path d="M12 3.2c-3.5 0-6.4 5.1-6.4 9.5a6.4 6.4 0 0 0 12.8 0c0-4.4-2.9-9.5-6.4-9.5z"/><path d="m8.6 13.6 1.7-1.4 1.7 1.4 1.7-1.4 1.7 1.4"/>',
    slots: '<rect x="3" y="5" width="18" height="14" rx="2.8"/><path d="M9 5v14M15 5v14"/><path d="M10.6 10.2h2.8l-1.9 4.3"/>',
  };
  const TABS = [['chapter', 'tabChapter'], ['queue', 'tabQueue'], ['dex', 'tabDex'], ['roam', 'tabRoam'], ['shiny', 'tabShiny'], ['eggs', 'tabEgg'], ['slots', 'tabSlots']];
  // The game's own breakpoint: below it, its menu becomes a bar along the bottom
  const PHONE = '(max-width: 640px)';
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:14px;border:1px solid #2c3450;background:linear-gradient(180deg,#1d2335,#131826);cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.45);touch-action:none;user-select:none}
#cc-btn:hover{border-color:#f6c445}
#cc-btn:focus-visible{outline:2px solid #f6c445;outline-offset:2px}
#cc-btn>img{width:30px;height:30px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#56d27a;border:2px solid #0f1320;box-shadow:0 0 8px rgba(86,210,122,.6)}
#cc-panel{--bg:#0f1320;--head:#131827;--card:#171c2b;--card2:#1f2538;--line:#262d44;--line2:#353e5d;--text:#eef1f8;--soft:#c6cce0;--dim:#97a1b9;--faint:#5f6987;--acc:#f6c445;--ink:#1a1405;--good:#56d27a;--shiny:#ffb648;--bad:#ff7b7b;position:fixed;right:76px;bottom:76px;z-index:99999;width:356px;height:520px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:var(--bg);color:var(--text);border:1px solid var(--line2);border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);font:13px/1.45 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible,#cc-panel select:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-head,#cc-panel .cc-tabs,#cc-panel .cc-qtop,#cc-panel .cc-dextop,#cc-panel .cc-foot{flex:none}
#cc-panel .cc-head{display:flex;align-items:center;gap:8px;height:40px;padding:0 6px 0 10px;background:var(--head);cursor:move;user-select:none;touch-action:none}
#cc-panel .cc-head>img{width:20px;height:20px}
#cc-panel .cc-title{font:700 13px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:.2px;white-space:nowrap}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-langs{display:inline-flex;padding:2px;border:1px solid var(--line);border-radius:999px;background:var(--card)}
#cc-panel .cc-langs button{border:0;background:none;color:var(--dim);font:600 11px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;padding:4px 8px;border-radius:999px;cursor:pointer}
#cc-panel .cc-langs button.cc-sel{background:var(--acc);color:var(--ink)}
#cc-panel .cc-x{border:0;background:none;color:var(--dim);font-size:15px;line-height:1;padding:6px 7px;border-radius:8px;cursor:pointer}
#cc-panel .cc-x:hover{color:var(--text);background:var(--card)}
#cc-panel .cc-grab{display:none;flex:none;justify-content:center;align-items:center;width:100%;height:18px;padding:0;border:0;background:var(--head);cursor:grab;touch-action:none}
#cc-panel .cc-grab i{width:38px;height:4px;border-radius:2px;background:var(--line2)}
#cc-panel .cc-resize{position:absolute;left:14px;right:14px;bottom:0;height:7px;cursor:ns-resize;touch-action:none;z-index:1}
#cc-panel .cc-resize::after{content:"";position:absolute;left:50%;bottom:2px;width:38px;height:3px;margin-left:-19px;border-radius:2px;background:var(--line2);opacity:0;transition:opacity .15s}
#cc-panel:hover .cc-resize::after{opacity:1}
#cc-panel .cc-tabs{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;padding:0 6px 6px;background:var(--head);border-bottom:1px solid var(--line);user-select:none}
#cc-panel .cc-tabs button{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;padding:6px 0 5px;border:0;border-radius:9px;background:none;color:var(--faint);font:600 10.5px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;transition:color .15s,background .15s}
#cc-panel .cc-tabs svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#cc-panel .cc-tabs span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-tabs button:hover{color:var(--text);background:rgba(255,255,255,.04)}
#cc-panel .cc-tabs button.cc-sel{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:var(--line2) transparent;padding:8px 4px 10px 8px;display:flex;flex-direction:column;gap:8px}
#cc-panel .cc-body>*{flex:none}
#cc-panel .cc-sec{padding:10px 11px;background:var(--card);border:1px solid rgba(255,255,255,.035);border-radius:11px}
#cc-panel .cc-label{display:flex;justify-content:space-between;align-items:center;gap:8px;font:600 11.5px/1.3 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--dim);margin-bottom:7px}
#cc-panel .cc-label>span:last-child{font-weight:500;color:var(--faint)}
#cc-panel .cc-sub{margin-top:5px;font-size:12px;color:var(--dim)}
#cc-panel .cc-note{margin:6px 0 0;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-body>.cc-note{margin:0;padding:0 4px}
#cc-panel .cc-empty{font-size:12px;color:var(--dim)}
#cc-panel .cc-dim{color:var(--dim)}
#cc-panel .cc-okc{color:var(--good)}
#cc-panel .cc-warn{color:var(--acc)}
#cc-panel .cc-big{font:32px/.9 "Jersey 10",system-ui;letter-spacing:.5px;color:var(--text)}
#cc-panel .cc-big small{font-size:18px;color:var(--dim);margin-left:4px}
#cc-panel .cc-kv{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:3px 0;font-size:12px}
#cc-panel .cc-kv>span{color:var(--dim)}
#cc-panel .cc-kv>b{font-weight:600;text-align:right}
#cc-panel .cc-pill{display:inline-flex;align-items:center;gap:3px;height:18px;padding:0 7px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--dim);font:600 10.5px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;vertical-align:middle}
#cc-panel .cc-pill.cc-good{background:rgba(86,210,122,.14);color:var(--good)}
#cc-panel .cc-pill.cc-gold{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-pill.cc-shiny{background:rgba(255,182,72,.16);color:var(--shiny)}
#cc-panel .cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(36px,1fr));gap:4px}
#cc-panel .cc-cell{position:relative;height:36px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-cell img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-cell.cc-shiny{border-color:rgba(255,182,72,.7);background:rgba(255,182,72,.08)}
#cc-panel .cc-cell.cc-shiny::after{content:"✦";position:absolute;top:1px;right:3px;font-size:9px;line-height:1;color:var(--shiny)}
#cc-panel .cc-cell>small{position:absolute;left:3px;bottom:1px;font:11px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-cell.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-cell.cc-top>small{color:var(--acc)}
#cc-panel .cc-cell.cc-stone{border-color:rgba(140,190,255,.5)}
#cc-panel .cc-kv img{width:22px;height:22px;vertical-align:middle;margin-right:4px}
#cc-panel .cc-hero{display:flex;align-items:baseline;gap:8px;margin:2px 0 4px}
#cc-panel .cc-hero>span{font-size:12.5px;color:var(--soft)}
#cc-panel .cc-bar{height:5px;margin-top:5px;border-radius:99px;background:var(--card2);overflow:hidden}
#cc-panel .cc-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-where{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#cc-panel .cc-ch{font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-stepn{font:22px/1 "Jersey 10",system-ui;color:var(--dim);white-space:nowrap}
#cc-panel .cc-cond{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;font-size:11.5px;color:var(--soft)}
#cc-panel .cc-cond>span{padding:2px 8px;border-radius:999px;background:var(--card2)}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(9,1fr);gap:4px}
#cc-panel .cc-mon{position:relative;height:36px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--card2);border:1px solid transparent;cursor:pointer;padding:0}
#cc-panel .cc-mon:hover{border-color:var(--line2)}
#cc-panel .cc-mon img,#cc-panel .cc-qi img,#cc-panel .cc-sug img,#cc-panel .cc-chip img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got img{opacity:.4}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:4px;left:4px;width:5px;height:5px;border-radius:50%;background:var(--good)}
#cc-panel .cc-mon.cc-tgt{border-color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-mon.cc-tgt img{opacity:1}
#cc-panel .cc-mon .cc-w{position:absolute;right:2px;bottom:1px;font-size:9px;line-height:1}
#cc-panel .cc-mon .cc-ph{position:absolute;left:2px;bottom:2px;width:11px;height:11px}
#cc-panel .cc-off{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line)}
#cc-panel .cc-off .cc-mon{background:transparent;border-color:var(--line)}
#cc-panel .cc-route{display:grid;grid-template-columns:repeat(14,1fr);gap:3px;margin-top:10px}
#cc-panel .cc-n{position:relative;height:22px;display:grid;place-items:center;border-radius:5px;background:var(--card2);color:var(--faint);font:15px/1 "Jersey 10",system-ui}
#cc-panel .cc-n.cc-catch{background:#2a3250;color:var(--soft)}
#cc-panel .cc-n.cc-hit{background:var(--acc);color:var(--ink)}
#cc-panel .cc-n.cc-past{opacity:.35}
#cc-panel .cc-n.cc-cur{outline:1.5px solid var(--text);outline-offset:1px}
#cc-panel .cc-n.cc-end{box-shadow:inset 0 -2px 0 var(--good)}
#cc-panel .cc-n .cc-phi{position:absolute;top:-5px;right:-4px;width:11px;height:11px;pointer-events:none}
#cc-panel .cc-n .cc-phi.cc-phx{opacity:.4}
#cc-panel .cc-n .cc-shi{position:absolute;top:-6px;left:-3px;font:normal 10px/1 system-ui;color:var(--shiny);pointer-events:none}
#cc-panel .cc-qn small img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
#cc-panel .cc-sum{margin-top:9px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-sum b{color:var(--acc);font-weight:600}
#cc-panel .cc-preview{margin-top:10px;border-top:1px solid var(--line);padding-top:8px}
#cc-panel .cc-preview-toggle{display:flex;justify-content:space-between;width:100%;padding:0;background:none;border:0;cursor:pointer;text-align:left;font-size:12px;color:var(--dim)}
#cc-panel .cc-preview-toggle b{font-weight:600}
#cc-panel .cc-preview-toggle span{color:var(--faint)}
#cc-panel .cc-preview-note{font-size:11.5px;color:var(--faint);margin:6px 0 0}
#cc-panel .cc-preview-row{display:grid;grid-template-columns:22px 1fr;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line)}
#cc-panel .cc-preview-toggle+.cc-preview-row{margin-top:6px}
#cc-panel .cc-drops{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px 12px;margin:8px 0 0;font-size:12px}
#cc-panel .cc-drops dt{color:var(--dim)}
#cc-panel .cc-drops dd{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;margin:0;color:var(--text);font-variant-numeric:tabular-nums}
#cc-panel .cc-drop-item{display:inline-flex;align-items:center;color:var(--soft)}
#cc-panel .cc-drop-item img{display:block}
#cc-panel .cc-drops-reset{display:block;margin:8px 0 0 auto;padding:0;border:0;background:none;color:var(--acc);font-size:11.5px;cursor:pointer}
#cc-panel .cc-preview-row>span{font:15px/1.3 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-preview-meta{font-size:11px;color:var(--faint)}
#cc-panel .cc-preview-mons{display:flex;flex-wrap:wrap;gap:2px 10px}
#cc-panel .cc-preview-mon{display:inline-flex;align-items:center;gap:4px;min-height:26px;font-size:12.5px}
#cc-panel .cc-preview-lv{margin-left:auto;align-self:center;font-size:11px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-qtop{position:relative;padding:8px 8px 0}
#cc-panel .cc-dextop{display:flex;flex-direction:column;gap:6px;padding:8px 8px 0}
#cc-panel .cc-search{width:100%;height:32px;padding:0 10px;background:var(--card);border:1px solid var(--line);border-radius:9px;color:var(--text);font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-search::placeholder{color:var(--faint)}
#cc-panel .cc-search:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-sugs{position:absolute;left:8px;right:8px;top:44px;z-index:2;background:var(--card2);border:1px solid var(--line2);border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.5);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:34px;padding:0 10px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:hover,#cc-panel .cc-sug:focus-visible{background:rgba(255,255,255,.05);outline:none}
#cc-panel .cc-sug .cc-sp{width:28px;display:flex;justify-content:center}
#cc-panel .cc-sug small{margin-left:auto;font-size:11px;color:var(--dim)}
#cc-panel .cc-dexbar{display:flex;align-items:center;gap:6px}
#cc-panel .cc-dexbar .cc-search{flex:1;min-width:0}
#cc-panel .cc-dextop select{flex:1 1 0;width:0;min-width:0;height:30px;padding:0 6px;background:var(--card);color:var(--text);border:1px solid var(--line);border-radius:8px;font:12px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-dexforms{display:flex;align-items:center;gap:5px;flex:none;font-size:12px;color:var(--soft);cursor:pointer;white-space:nowrap}
#cc-panel .cc-dexforms input{accent-color:var(--acc);margin:0}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
#cc-panel .cc-qi{display:grid;grid-template-columns:14px 34px minmax(0,1fr) auto;align-items:center;gap:6px;min-height:42px;padding:3px 6px 3px 4px;border-radius:9px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-qi.cc-active{border-color:var(--acc);background:rgba(246,196,69,.07)}
#cc-panel .cc-qi.cc-dragging{position:relative;z-index:2;background:var(--card);box-shadow:0 6px 16px rgba(0,0,0,.45)}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px 0 var(--acc)}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px 0 var(--acc)}
#cc-panel .cc-grip{align-self:stretch;display:flex;align-items:center;justify-content:center;cursor:grab;color:var(--faint);font-size:12px;line-height:1;user-select:none;touch-action:none}
@media (pointer:coarse){#cc-panel .cc-qi[data-qi]{grid-template-columns:26px 34px minmax(0,1fr) auto}#cc-panel .cc-grip{font-size:16px}}
#cc-panel .cc-qi .cc-sp{display:flex;justify-content:center}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small{display:block;font-size:11.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn small.cc-ok{color:var(--good)}
#cc-panel .cc-qn small.cc-hunt{color:var(--acc)}
#cc-panel .cc-qn small.cc-wrap{white-space:normal}
#cc-panel .cc-qx{background:none;border:0;color:var(--faint);cursor:pointer;padding:4px;font-size:13px}
#cc-panel .cc-qx:hover{color:var(--text)}
#cc-panel .cc-qi.cc-ri{grid-template-columns:34px minmax(0,1fr) auto}
#cc-panel .cc-qi.cc-chosen{border-color:var(--acc)}
#cc-panel .cc-ri .cc-chip-n{display:inline-block}
#cc-panel .cc-radd{padding:5px 10px;border:1px solid var(--line2);border-radius:8px;background:var(--card);color:var(--text);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}
#cc-panel .cc-radd:hover{border-color:var(--acc)}
#cc-panel .cc-radd.cc-in{border-color:var(--acc);color:var(--acc)}
#cc-panel .cc-radd:disabled{opacity:.45;cursor:default}
#cc-panel .cc-radd.cc-pick{display:inline-flex;align-items:center;justify-content:center;width:96px;height:28px;padding:0 8px;line-height:1}
#cc-panel .cc-pick span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-dexrow{cursor:pointer}
#cc-panel .cc-dexrow:hover,#cc-panel .cc-dexrow.cc-open{border-color:var(--line2)}
#cc-panel .cc-dexmore{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:4px 4px 6px;font-size:11.5px;color:var(--soft);overflow-wrap:anywhere;cursor:auto}
#cc-panel .cc-dexpages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;font-size:12px;color:var(--dim)}
#cc-panel .cc-chips{display:flex;flex-wrap:wrap;gap:5px}
#cc-panel .cc-chip{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 9px 0 4px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--text);font-size:12px;cursor:pointer}
#cc-panel .cc-chip:hover{border-color:var(--acc)}
#cc-panel .cc-chip-n{min-width:16px;height:16px;margin-left:3px;border-radius:8px;background:var(--line2);font-size:10.5px;line-height:16px;text-align:center}
#cc-panel .cc-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--line);border-radius:999px;background:var(--card2)}
#cc-panel .cc-seg button{border:0;background:none;color:var(--dim);font:600 11.5px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;padding:5px 10px;border-radius:999px;cursor:pointer}
#cc-panel .cc-seg button.cc-sel{background:var(--acc);color:var(--ink)}
#cc-panel .cc-seg.cc-wide{display:flex}
#cc-panel .cc-seg.cc-wide button{flex:1;padding:7px 10px}
#cc-panel .cc-seg.cc-turns{flex-wrap:wrap;border-radius:14px}
#cc-panel .cc-seg.cc-turns button{flex:1 0 auto;padding:7px 8px}
#cc-panel .cc-seg.cc-turns img{vertical-align:-3px;margin-left:3px}
#cc-panel .cc-bets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-bet{display:flex;flex-direction:column;gap:5px;padding:9px 10px 8px;border:1px solid var(--line);border-radius:10px;background:var(--card2);font-variant-numeric:tabular-nums}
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
#cc-panel .cc-fold{text-align:center;font-size:11px;line-height:1.3;color:var(--faint)}
#cc-panel .cc-qi .cc-star{font-size:18px;line-height:1;color:var(--shiny)}
#cc-panel .cc-qi .cc-star.cc-maybe{color:var(--acc);opacity:.7}
#cc-panel .cc-foot{padding:8px 10px 9px;display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--line);background:var(--head)}
#cc-panel .cc-line{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-line>span:first-child{flex:1}
#cc-panel .cc-tog{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);text-align:left;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
#cc-panel .cc-tog:hover{border-color:var(--line2)}
#cc-panel .cc-tog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--text)}
#cc-panel .cc-steprow{gap:5px;cursor:default}
#cc-panel .cc-steprow>span:first-child{flex:none}
#cc-panel .cc-steprow>span:nth-of-type(2){flex:1}
#cc-panel .cc-sec .cc-tog{margin-top:9px}
#cc-panel .cc-switch{position:relative;width:38px;height:22px;flex:none}
#cc-panel .cc-switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:999px;background:var(--card2);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,box-shadow .15s}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--dim);box-shadow:0 1px 3px rgba(0,0,0,.45);transition:transform .15s,background .15s}
#cc-panel .cc-switch input:checked+i,#cc-panel .cc-on .cc-switch i{background:var(--acc);box-shadow:none}
#cc-panel .cc-switch input:checked+i::after,#cc-panel .cc-on .cc-switch i::after{transform:translateX(16px);background:var(--ink)}
#cc-panel .cc-switch input:focus-visible+i,#cc-panel .cc-tog:focus-visible .cc-switch i{outline:2px solid var(--acc);outline-offset:2px}
#cc-panel .cc-switch input:disabled{cursor:not-allowed}
#cc-panel .cc-line.cc-dis{opacity:.45;cursor:not-allowed}
#cc-panel .cc-foot>[data-extra]{padding:2px 11px 0}
#cc-panel .cc-num{width:36px;height:24px;padding:0 4px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:7px;color:var(--text);font:17px/1 "Jersey 10",system-ui;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-stat{padding:0 11px;font-size:11.5px;color:var(--dim);min-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-stat.cc-gold{color:var(--acc);font-weight:600}
#cc-panel [hidden]{display:none!important}
#cc-toast{position:fixed;left:50%;top:18px;z-index:100000;transform:translate(-50%,-12px);opacity:0;pointer-events:none;padding:9px 16px;border-radius:12px;background:#171c2b;border:1px solid #f6c445;color:#eef1f8;font:600 13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.5);transition:opacity .2s,transform .2s}
#cc-toast.cc-show{opacity:1;transform:translate(-50%,0)}
.dexcard .cc-dexadd{margin-right:6px;padding:4px 9px;border:1px solid #353e5d;border-radius:8px;background:#1f2538;color:#eef1f8;font:600 12px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
.dexcard .cc-dexadd:hover{border-color:#f6c445}
.dexcard .cc-dexadd.cc-in{border-color:#f6c445;color:#f6c445}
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
/* Phones: a sheet above the game's bottom bar, half the screen high or tall (.cc-full), slots as one table */
@media ${PHONE}{
#cc-btn{right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px))}
#cc-panel{left:8px!important;right:8px!important;top:auto!important;bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;width:auto;height:46vh;height:46dvh;max-height:calc(100vh - 100px);max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px));border-radius:16px;transition:height .2s ease}
#cc-panel.cc-full{height:calc(100vh - 100px);height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px))}
#cc-panel.cc-drag{transition:none}
#cc-panel .cc-grab{display:flex}
#cc-panel .cc-resize{display:none}
#cc-panel .cc-head{height:30px;cursor:default}
#cc-panel .cc-tabs{display:flex;padding:0 4px 4px}
#cc-panel .cc-tabs button{flex:1 1 auto;padding:6px 3px;font-size:12px}
#cc-panel .cc-tabs svg{display:none}
#cc-panel .cc-qtop{padding:6px 6px 0}
#cc-panel .cc-body{padding:6px 2px 8px 6px;gap:6px}
#cc-panel .cc-sec{padding:8px 9px}
#cc-panel .cc-foot{padding:6px 10px 7px;gap:4px}
#cc-panel .cc-tog{padding:3px 2px 3px 4px;border-color:transparent;background:none}
#cc-panel .cc-foot:not(:has(.cc-tog:not([hidden]) input:checked)) [data-extra]{display:none}
#cc-panel .cc-search,#cc-panel .cc-dextop select{font-size:16px}
#cc-panel .cc-bets{display:none}
#cc-panel .cc-btab{display:table}
#cc-panel .cc-btab-cost{display:inline}
#cc-toast{width:max-content;max-width:calc(100vw - 24px)}
.dexcard .dc-head:has(.cc-dexadd){flex-wrap:wrap;row-gap:6px}
}
@media (prefers-reduced-motion:reduce){#cc-panel,#cc-panel .cc-switch i,#cc-panel .cc-switch i::after,#cc-panel .cc-tabs button,#cc-toast{transition:none}}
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
    panel.innerHTML = `<button class="cc-grab" type="button" aria-label="resize"><i></i></button><div class="cc-head"><img src="${ICON.ball}" alt=""><b class="cc-title" data-t="title"></b><span class="cc-gap"></span>
<span class="cc-langs"><button data-l="zh">中</button><button data-l="en">EN</button></span><button class="cc-x" data-x aria-label="close">✕</button></div>
<nav class="cc-tabs">${TABS.map(([k, label]) => `<button data-tab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON[k]}</svg><span data-t="${label}"></span></button>`).join('')}</nav>
<div class="cc-qtop" data-for="queue shiny"><input class="cc-search" type="search" autocomplete="off"><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off" data-dex-q><label class="cc-dexforms"><input type="checkbox" data-dex-forms><span data-t="dexForms"></span></label></div><div class="cc-dexbar"><select data-dex-scope></select><select data-dex-filter></select><select data-dex-type></select></div></div>
<div class="cc-body"></div>
<div class="cc-foot">
  <label class="cc-line cc-tog" data-for="chapter" data-autorow><span data-t="auto"></span><span class="cc-switch"><input type="checkbox" data-auto><i></i></span></label>
  <label class="cc-line cc-tog" data-for="chapter" data-itemrow><span data-t="itemAuto"></span><span class="cc-switch"><input type="checkbox" data-itemauto><i></i></span></label>
  <div class="cc-line cc-tog cc-steprow" data-for="chapter" data-steprow><span data-t="stepAutoA"></span><input class="cc-num" type="number" min="1" max="99" data-stepat><span data-t="stepAutoB"></span><label class="cc-switch"><input type="checkbox" data-stepauto><i></i></label></div>
  <label class="cc-line cc-tog" data-for="queue" data-qrow><span data-t="qAuto"></span><span class="cc-switch"><input type="checkbox" data-qauto><i></i></span></label>
  <div class="cc-line" data-extra data-for="chapter queue"><span data-t="extra"></span><input class="cc-num" type="number" min="0" max="20" data-min>
  <span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></div>
  <div class="cc-stat"></div>
</div>
<div class="cc-resize" aria-hidden="true"></div>`;
    root.append(btn, panel);
    cleanups.push(() => { style.remove(); btn.remove(); panel.remove(); toastEl?.remove(); document.querySelectorAll('.dexcard .cc-dexadd').forEach((b) => b.remove()); });
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    els.foot = panel.querySelector('.cc-foot');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    els.auto = panel.querySelector('[data-auto]');
    els.autoRow = panel.querySelector('[data-autorow]');
    els.qauto = panel.querySelector('[data-qauto]');
    els.qRow = panel.querySelector('[data-qrow]');
    els.itemAuto = panel.querySelector('[data-itemauto]');
    els.itemRow = panel.querySelector('[data-itemrow]');
    els.stepAuto = panel.querySelector('[data-stepauto]');
    els.stepRow = panel.querySelector('[data-steprow]');
    els.stepAt = panel.querySelector('[data-stepat]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.extra = panel.querySelector('[data-extra]');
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
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true); loadNames(lang).then(() => render(true));
    }));
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; store.set('tab', tab); body.scrollTop = 0; render(true); }));
    const dexInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); dexPage = 0; dexOpen = null; body.scrollTop = 0; render(true); });
    dexInput('[data-dex-scope]', 'change', (el) => { dexScope = el.value; });
    dexInput('[data-dex-filter]', 'change', (el) => { dexFilter = el.value; });
    dexInput('[data-dex-type]', 'change', (el) => { dexType = el.value; });
    dexInput('[data-dex-forms]', 'change', (el) => { dexForms = el.checked; });
    dexInput('[data-dex-q]', 'input', (el) => { dexQuery = el.value; });

    body.addEventListener('click', (e) => {
      const add = e.target.closest('[data-dex-add]');
      if (add) { const id = +add.dataset.dexAdd; if (dexEntries().some((r) => r.add === id)) addToQueue(id); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); dexOpen = null; body.scrollTop = 0; render(true); return; }
      const card = e.target.closest('[data-dex-card]');
      // On a phone the sheet sits over the game's card, so it steps aside for it
      if (card) { if (matchMedia(PHONE).matches) setOpen(false); openDexCard(+card.dataset.dexCard); return; }
      const row = e.target.closest('.cc-dexrow[data-dex-id]');
      if (row && !e.target.closest('button, .cc-dexmore')) { const id = +row.dataset.dexId; dexOpen = dexOpen === id ? null : id; render(true); return; }
      const shpick = e.target.closest('[data-shpick]');
      if (shpick) { toggleShinyPick(+shpick.dataset.shpick); return; }
      const choose = e.target.closest('[data-shchoose]');
      if (choose) { chooseShiny(+choose.dataset.shchoose, +choose.dataset.shn); return; }
      const optPage = e.target.closest('[data-shopt-page]');
      if (optPage) { shinyOptPage = Math.max(0, shinyOptPage + +optPage.dataset.shoptPage); render(true); return; }
      const optView = e.target.closest('[data-shopt-view]');
      if (optView) { shinyOptAll = optView.dataset.shoptView === 'all'; store.set('shinyOptAll', shinyOptAll); shinyOptPage = 0; render(true); return; }
      const optN = e.target.closest('[data-shopt-n]');
      if (optN) { shinyOptN = +optN.dataset.shoptN; shinyOptPage = 0; render(true); return; }
      if (e.target.closest('[data-preview-toggle]')) { previewOpen = !previewOpen; store.set('previewOpen', previewOpen); render(true); return; }
      if (e.target.closest('[data-drops-toggle]')) { dropsOpen = !dropsOpen; store.set('dropsOpen', dropsOpen); render(true); return; }
      if (e.target.closest('[data-drops-reset]')) { try { resetDrops(); } catch {} render(true); return; }
      const casino = e.target.closest('[data-casino]');
      if (casino) { casinoView = oneOf(casino.dataset.casino, ['slots', 'pachi'], 'slots'); store.set('casinoView', casinoView); render(true); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'shauto') { setShinyAuto(!shinyAuto); return; }
        if (act.dataset.act === 'shautopick') { setShinyAutoPick(!shinyAutoPick); return; }
        if (act.dataset.act === 'shberry') { setBerryAuto(!berryAuto); return; }
        if (act.dataset.act === 'dexbulk') {
          const n = enqueue(dexEntries().filter((r) => r.add != null && !r.queued).map((r) => r.add));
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

    // Target, item and step replays are exclusive: turning one on turns the others off
    const onlyReplay = (keep) => {
      notice = '';
      if (keep !== 'auto') { auto = false; store.set('auto', false); }
      if (keep !== 'items') { itemAuto = false; store.set('itemAuto', false); }
      if (keep !== 'steps') { stepAuto = false; store.set('stepAuto', false); }
    };
    els.auto.addEventListener('change', () => {
      auto = els.auto.checked; cancelQueued(); pausedByGuard = false; emptyRuns = 0;
      if (auto) onlyReplay('auto');
      store.set('auto', auto); syncControls(); tick(true);
    });
    els.itemAuto.addEventListener('change', () => {
      itemAuto = els.itemAuto.checked; cancelQueued(); itemEmpty = null;
      if (itemAuto) onlyReplay('items');
      store.set('itemAuto', itemAuto); syncControls(); tick(true);
    });
    els.stepAuto.addEventListener('change', () => {
      stepAuto = els.stepAuto.checked; cancelQueued();
      if (stepAuto) onlyReplay('steps');
      store.set('stepAuto', stepAuto); syncControls(); tick(true);
    });
    els.stepAt.addEventListener('change', () => { setStepAt(els.stepAt.value); els.stepAt.value = stepAt; });
    els.qauto.addEventListener('change', () => { qauto = els.qauto.checked; cancelQueued(); emptyRuns = 0; queueEmpty = null; zoneLost.clear(); notice = ''; store.set('qauto', qauto); syncControls(); tick(true); });
    // setExtra clamps; the inputs show what it kept
    const onExtra = () => { setExtra(els.min.value, els.max.value); els.min.value = extraMin; els.max.value = extraMax; };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);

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

  function syncControls() {
    if (!els.auto) return;
    els.auto.checked = auto;
    els.auto.disabled = qauto;
    els.autoRow.classList.toggle('cc-dis', qauto);
    els.autoRow.classList.toggle('cc-on', auto);
    els.itemAuto.checked = itemAuto;
    els.itemAuto.disabled = qauto;
    els.itemRow.classList.toggle('cc-dis', qauto);
    els.itemRow.classList.toggle('cc-on', itemAuto);
    els.stepAuto.checked = stepAuto;
    els.stepAuto.disabled = qauto;
    els.stepRow.classList.toggle('cc-dis', qauto);
    els.stepRow.classList.toggle('cc-on', stepAuto);
    els.qauto.checked = qauto;
    els.qRow.classList.toggle('cc-on', qauto);
    btn.classList.toggle('cc-on', auto || qauto || itemAuto || stepAuto || shinyAuto);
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
        if (tab !== 'shiny') return inQueue(id) ? T().dexIn : ownedIn(id, queueReg) ? T().dexHeld : inDex(id) ? T().dexApart : NS.Game.S.dex?.[id] ? T().dexLost : '';
        const form = shinyFormId(id);
        return (form !== id ? `→ ${esc(rawName(form))} ` : '') + (shinyPicks.has(form) ? '✓' : shinyOwned(id) ? T().shOwned : '');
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
      if (tab === 'shiny') toggleShinyPick(shinyFormId(+b.dataset.add)); else addToQueue(+b.dataset.add);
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
    const tip = `${nameOf(s.id)} · ${got ? T().caught : inDex(s.id) ? T().dexApart : T().uncaught}${ph}${w ? ' · ' + [...s.when].map((k) => cond(k).name).join(' / ') : ''}${tgt ? ' · ' + T().target : ''}`;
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
    if (!mode && tab === 'shiny') return { kind: 'shiny', targets: shinyPicks, active: false };
    return { kind: 'chapter', targets: picks, active: mode === 'chapter' };
  }
  function roamAwayText(id) {
    const ch = roamChapter(id);
    return ch == null ? T().roamMoving : T().roamAway(rawName(id), placeName(ch));
  }
  function previewHTML() {
    const t = T();
    const head = `<button class="cc-preview-toggle" data-preview-toggle aria-expanded="${previewOpen}" title="${esc(t.previewTip)}"><b>${t.preview}</b><span>${previewOpen ? t.previewHide : t.previewShow}</span></button>`;
    if (!previewOpen) return `<div class="cc-preview">${head}</div>`;
    const sh = shinyStep();
    const rows = encounterPreview().map((r) => {
      const shiny = r.shiny || (sh && sh.i >= 0 && r.step === sh.i + 1);
      const meta = [r.kind === 'unknown' ? t.previewUnknown : '', Number.isFinite(r.level) ? t.previewLevel(r.level) : '', shiny ? `<span class="cc-warn">✦ ${t.shShiny}</span>` : ''].filter(Boolean).join(' · ');
      const entries = r.entries.map((e) => `<span class="cc-preview-mon">${spr(e.id, 24, 22)}${esc(rawName(e.id))}${r.entries.length > 1 ? ` <span class="cc-dim">${(e.p * 100).toFixed(1)}%</span>` : ''}</span>`).join('');
      return `<div class="cc-preview-row"><span>${r.step}</span><div class="cc-preview-mons">${entries}${meta ? `<span class="cc-preview-lv">${meta}</span>` : ''}</div></div>`;
    }).join('');
    return `<div class="cc-preview">${head}${rows || `<div class="cc-preview-note">${t.previewEmpty}</div>`}</div>`;
  }
  // This chapter's drops so far (see trackDrops), with an hourly rate once ten minutes have passed
  function dropsHTML() {
    const t = T(), g = dropGains();
    if (!g) return '';
    const head = `<button class="cc-preview-toggle" data-drops-toggle aria-expanded="${dropsOpen}" title="${esc(t.dropsTip)}"><b>${t.drops}</b><span>${dropsOpen ? t.previewHide : t.previewShow}</span></button>`;
    if (!dropsOpen) return `<div class="cc-preview">${head}</div>`;
    const rate = (n) => (g.ms >= 10 * 60000 && n > 0 ? `<span class="cc-dim">· ${t.dropsRate(num(Math.round(n / g.ms * HOUR)))}</span>` : '');
    const min = Math.floor(g.ms / 60000);
    const items = g.items.map(([id, n]) => `<span class="cc-drop-item" title="${esc(itemName(id))}"><img src="${esc(itemSrc(id))}" width="20" height="20" alt="">×${num(n)}</span>`).join('');
    const rows = [
      [t.dropsTime, t.shHM(Math.floor(min / 60), min % 60)],
      [t.dropsBattles, `<span>${num(g.battles)}</span>${rate(g.battles)}`],
      [t.dropsCaught, `<span>${num(g.caught)}</span>${g.shiny ? `<span class="cc-warn">✦ ${t.dropsShiny(g.shiny)}</span>` : ''}`],
      g.hatched ? [t.dropsHatched, num(g.hatched)] : null,
      [t.dropsXp, `<span>+${num(g.xp)}</span>${rate(g.xp)}`],
      [t.dropsMoney, `<span>+${num(g.earned)} ₽</span>${rate(g.earned)}`],
      g.coinIn ? [esc(itemName('coin')), `+${num(g.coinIn)}`] : null,
      [t.dropsItems, items || `<span class="cc-dim">${t.dropsNone}</span>`],
    ].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    return `<div class="cc-preview">${head}<dl class="cc-drops">${rows}</dl><button class="cc-drops-reset" data-drops-reset>${t.dropsReset}</button></div>`;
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
      const shiny = sh?.i === i ? ` · ✦ ${t.shShiny} #${sh.n}` : '';
      const tip = `${i + 1} · ${tr(n.name || '')} · ${t.types[n.type] || n.type}${ph ? ' · ' + (t.phKinds[ph] || ph) : ''}${roam}${hit && !roam && !items ? ' · ' + r.hits[i].map(nameOf).join(', ') : ''}${shiny}${i === end ? ' · ' + t.replayAt : ''}`;
      return `<span class="${cls}" title="${esc(tip)}">${i + 1}${ph ? phIcon(ph, n.type === 'wild' ? 'cc-phi' : 'cc-phi cc-phx') : ''}${shiny ? '<i class="cc-shi">✦</i>' : ''}</span>`;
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
        : `<b>${left === 0 ? t.itemHere : t.itemLast(items.last + 1, left)}</b>${end >= r.cur ? `<span class="cc-dim"> · ${t.replayAfter(Math.min(end, r.nodes.length - 1) + 1)}</span>` : ''}`;
    } else if (kind === 'shiny') sum = !sh ? '' : sh.away?.length ? t.shOnlyRun(sh.n, sh.away.map(regionName)) : sh.i < 0 ? t.shNotRun(sh.n) : `<b>${t.shStepHere(sh.n, sh.i + 1, sh.i - r.cur)}</b>`;
    else if (!targets.size) sum = kind === 'queue' ? t.qNoneHere : kind === 'roam' ? t.roamNoneHere : tab === 'chapter' ? t.noPicks : t.noTargets;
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
<div class="cc-route">${cells}</div><div class="cc-sum">${sum}</div>${tab === 'chapter' ? dropsHTML() + previewHTML() : ''}</div>`;
  }
  const speciesHere = () => { const adv = ADV(); return special(adv) ? [] : chapterSpecies(adv.chapter); };

  function chapterHTML() {
    const t = T(), species = speciesHere(), focus = huntFocus();
    const card = runCard(species, focus);
    if (special(ADV())) return card;
    const now = species.filter((s) => s.on), off = species.filter((s) => !s.on);
    if (!species.length) return card;
    return card + `<div class="cc-sec"><div class="cc-mons">${now.map((s) => monCell(s, focus.targets)).join('')}</div>
${off.length ? `<div class="cc-mons cc-off" title="${esc(t.other)}">${off.map((s) => monCell(s, focus.targets)).join('')}</div>` : ''}</div>`;
  }

  function queueHTML() {
    const t = T();
    normQueue();
    const card = runCard(speciesHere(), huntFocus());
    // A caught entry stays in the queue unseen, and shows again as pending when that Pokémon is lost
    if (!queue.some((e) => !isDone(e))) return card + `<div class="cc-sec cc-empty">${t.qEmpty}</div>`;
    const plan = queuePlan();
    const pick = qauto ? plan.pick : null;
    const rows = queue.map((e, qi) => {
      if (isDone(e)) return '';
      const id = e.id;
      let line, cls = '', tip = `${regionName(e.reg)} · ${t.drag}`;
      if (!regionOpen(e.reg)) { line = `<small>${esc(regionName(e.reg))}</small>`; tip = t.qRegionLocked(regionName(e.reg)); }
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
      return `<li class="cc-qi${cls}" data-qi="${qi}" title="${esc(tip)}"><span class="cc-grip">⋮⋮</span><span class="cc-sp">${spr(id, 30, 28)}</span>
<span class="cc-qn"><b>${nameOf(id)}</b>${line}</span><button class="cc-qx" data-qdel="${qi}" aria-label="remove">✕</button></li>`;
    }).join('');
    return card + `<div class="cc-sec"><ol class="cc-q">${rows}</ol></div>`;
  }

  function roamHTML() {
    const t = T(), all = roamList(), list = all.filter((r) => !r.caught);
    const card = runCard(speciesHere(), huntFocus());
    if (!list.length) return card + `<div class="cc-sec cc-empty">${all.length ? t.roamAllCaught : t.roamNone}</div>`;
    const now = gameNow();
    // The queue hunts roamers like any other entry; this tab shows where the ones still free are and adds them to it
    const hunting = qauto ? queuePlan().pick?.id : null;
    const rows = list.map((r) => {
      const queued = inQueue(r.id), active = hunting === r.id;
      const line = !r.at || r.at.until <= now || !Number.isInteger(r.at.ch) ? t.roamMoving
        : t.roamAt(placeName(r.at.ch), Math.max(1, Math.ceil((r.at.until - now) / 60000)));
      return `<li class="cc-qi cc-ri${active ? ' cc-active' : ''}"><span class="cc-sp">${spr(r.id, 30, 28)}</span><span class="cc-qn"><b>${nameOf(r.id)}</b><small${active ? ' class="cc-hunt"' : ''}>${active ? '▶ ' : ''}${esc(line)}</small></span><button class="cc-radd${queued ? ' cc-in' : ''}" data-rq="${r.id}">${queued ? t.dexIn : t.dexAdd}</button></li>`;
    }).join('');
    return card + `<div class="cc-sec"><ol class="cc-q">${rows}</ol></div>`;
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
  // A form shows under its base species' number and name, with the game's label for it
  function dexName(mon) {
    const base = dexBase(mon);
    if (base === mon.id) return rawName(mon.id);
    let label = '';
    try { label = NS.FORMS?.label?.(mon.id) || ''; } catch {}
    return `${rawName(base)} · ${label || mon.form || mon.name || mon.id}`;
  }
  const spotText = (s) => spotWhere(s) + (s.on ? rateText(s) : ` · ${s.req ? reqText(s.req) : [...s.when].map((k) => cond(k).name).join(' / ') || T().dexWait}`);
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
      lines.push(...spots.sort((a, b) => spotRate(b) - spotRate(a)).map(spotText));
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
    const add = r.add != null ? `<button class="cc-radd${r.queued ? ' cc-in' : ''}" data-dex-add="${r.add}"${r.queued ? ' disabled' : ''}>${r.queued ? t.dexIn : r.plan ? t.dexAddBase : t.dexAdd}</button>` : '';
    const more = open ? `<div class="cc-dexmore">${dexMore(r).map((s) => `<span>${esc(s)}</span>`).join('')}<button class="cc-radd" data-dex-card="${r.id}">${t.dexCard}</button></div>` : '';
    return `<li class="cc-qi cc-ri cc-dexrow${open ? ' cc-open' : ''}" data-dex-id="${r.id}" aria-expanded="${open}"><span class="cc-sp">${spr(r.id, 30, 28)}</span><span class="cc-qn"><b>#${dexBase(r.mon)} ${esc(dexName(r.mon))}${r.owned ? ' <span class="cc-ok">✓</span>' : r.apart ? ` <span class="cc-dim">${t.dexApart}</span>` : r.lost ? ` <span class="cc-dim">${t.dexLost}</span>` : ''}</b><small>${esc(dexSourceText(r))}</small></span>${add}${more}</li>`;
  }
  function dexHTML() {
    const t = T(), rows = dexList(), pages = Math.max(1, Math.ceil(rows.length / DEX_PAGE));
    dexPage = Math.min(dexPage, pages - 1);
    const page = rows.slice(dexPage * DEX_PAGE, (dexPage + 1) * DEX_PAGE);
    // Sources take a lookup each: the rows on this page, and every missing row for the counts and the bulk button
    for (const r of rows) if (!r.owned || page.includes(r)) Object.assign(r, dexSource(r.id, r.owned));
    const scope = dexSpecies(), own = scope.filter((m) => ownedIn(m.id, queueReg)).length, missing = rows.filter((r) => !r.owned);
    const addable = new Set(missing.filter((r) => r.add != null && !r.queued).map((r) => r.add)).size;
    const pager = pages > 1 ? `<div class="cc-dexpages"><button class="cc-radd" data-dex-page="-1"${dexPage ? '' : ' disabled'}>${t.dexPrev}</button><span>${t.dexPage(dexPage + 1, pages)}</span><button class="cc-radd" data-dex-page="1"${dexPage < pages - 1 ? '' : ' disabled'}>${t.dexNext}</button></div>` : '';
    return `<div class="cc-sec"><b title="${esc(t.dexTip)}">${t.dexSummary(own, scope.length, rows.length)}</b><div class="cc-sub"><button class="cc-radd" data-act="dexbulk"${addable ? '' : ' disabled'}>${t.dexBulk(addable)}</button></div></div><div class="cc-sec"><ol class="cc-q">${page.map(dexRowHTML).join('')}</ol>${rows.length ? '' : `<div class="cc-empty">${t.dexNone}</div>`}${pager}</div>`;
  }

  // The next wild shiny: how many wild battles away, the shinies ahead with the ordinary battles between them folded,
  // the switches, what the next one can be wherever steering can still put it, and the targets. In an event, league,
  // tower or legend zone the card says its battles take no number, and the rest still holds.
  function shinyHTML() {
    const t = T(), card = runCard(speciesHere(), huntFocus());
    try { normShinyPicks(); } catch {}
    let f = null;
    try { f = shinyForecast(); } catch {}
    if (!f || !(f.base > 0)) return card + `<div class="cc-sec cc-empty">${t.previewUnknown}</div>`;
    const sub = (s, cls = '') => `<div class="cc-sub${cls}">${s}</div>`;
    const hm = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return t.shHM(Math.floor(m / 60), m % 60); };
    const pace = pacePerHour(), n = f.now;
    let head = `<div class="cc-label" title="${esc(t.shTip)}"><span>${t.shNextLabel}</span></div>`;
    if (f.live) head += sub(`<b class="cc-warn">✦ ${t.shOn(f.live.n)} · ${nameOf(f.live.id)}</b>`);
    if (n == null) head += sub(`<b>${t.shNone(num(SHINY_SCAN))}</b>`);
    else {
      const k = n - f.w;
      head += `<div class="cc-hero"><b class="cc-big">${num(k)}</b><span>${k ? t.shAhead(n) : t.shNextUp(n)}</span></div>`;
      if (pace) head += sub(`${t.shEta(hm(k / pace * HOUR))} · ${t.shPace(Math.round(pace))}`);
    }
    const away1 = f.away[0];
    if (away1 && (n == null || away1.n < n)) head += sub(esc(t.shAwayFirst(away1.n, num(away1.n - f.w), away1.away.map(regionName))));
    let seq = '', eat = '', have = 0;
    try { have = f.top ? Math.max(0, +NS.Game.itemCount(f.top[0]) || 0) : 0; } catch {}
    const EAT = { lasts: t.shEatLasts, at: t.shEatAt, soon: t.shEatSoon, none: t.shEatNone, failed: t.shEatFailed, nobag: t.shEatNoBag };
    // The list for the region you are in, with the shinies only another opened region gives up to its last row
    const list = new Map(f.ahead.map((h) => [h.n, h]));
    for (const h of f.away) if (!f.ahead.length || h.n < f.ahead.at(-1).n) list.set(h.n, { ...list.get(h.n), ...(list.has(h.n) ? { away: h.away } : h) });
    if (list.size) {
      const berry = f.top ? esc(itemName(f.top[0])) : '';
      const tip = (h) => {
        if (!pace) return '';
        const b = berryWhen(h, f, pace);
        return b.covered ? t.shBerryLasts : b.now ? t.shBerryNow : t.shBerryAt(b.at);
      };
      let at = null;
      const rows = [...list.values()].sort((a, b) => a.n - b.n).map((h) => {
        const k = h.n - f.w, gap = at != null && h.n > at ? `<li class="cc-fold">${t.shGap(num(h.n - at))}</li>` : '';
        at = h.n + 1;
        const more = h.plain ? (pace ? t.shAbout(hm(k / pace * HOUR)) : '') : tip(h);
        const pill = h.plain ? `<span class="cc-pill cc-shiny">${t.shShiny}</span>` : `<span class="cc-pill cc-gold" title="${t.shOnlyBerry(berry)}">${berry}</span>`;
        const where = h.away?.length ? `<small class="cc-warn">${esc(t.shOnlyIn(h.away.map(regionName)))}</small>` : '';
        const c = choiceAt(h.n), pk = c?.id ? `<small class="cc-okc">${esc((c.auto ? t.shPickedAuto : t.shPicked)(rawName(c.id)))}</small>` : '';
        return `${gap}<li class="cc-qi cc-ri"><span class="cc-sp cc-star${h.plain ? '' : ' cc-maybe'}">✦</span><span class="cc-qn"><b>#${h.n}</b><small>${t.shToGo(num(k))}</small>${more ? `<small>${more}</small>` : ''}${where}${pk}</span>${pill}</li>`;
      }).join('');
      const state = f.active ? t.shBerryOn(esc(itemName(f.active)), Math.ceil(f.left / 60000)) : f.top ? t.shBerryHave(berry, num(have)) : '';
      eat = f.top ? `<button class="cc-line cc-tog${berryAuto ? ' cc-on' : ''}" data-act="shberry" aria-pressed="${berryAuto}" title="${esc(t.shEatTip(itemName(f.top[0]), BERRY_BLIND))}"><span>${t.shEat(berry)}</span><span class="cc-switch"><i></i></span></button>${berryState ? sub(EAT[berryState.k](berry, berryState.n)) : ''}` : '';
      seq = `<div class="cc-sec"><div class="cc-label"><span>${t.shSeqLabel}</span><span>${state}</span></div><ol class="cc-q">${rows}</ol></div>`;
    }
    const chips = [...shinyPicks].map((id, i) => `<button class="cc-chip" data-shpick="${id}" title="${esc(rawName(id) + (shinyOwned(id) ? ' · ' + t.shOwned : ''))}">${shinyPicks.size > 1 ? `<b class="cc-chip-n">${i + 1}</b>` : ''}<span class="cc-sp">${spr(id, 22, 20, true)}</span>${nameOf(id)}<span class="cc-dim">✕</span></button>`).join('');
    // The switches: steering, with the capture berry it eats; the automatic pick; and the shiny berry
    const cap = topBerry('capture');
    const autoBtn = `<button class="cc-line cc-tog${shinyAuto ? ' cc-on' : ''}" data-act="shauto" aria-pressed="${shinyAuto}" title="${esc(t.shAutoTip(LAND_AHEAD, cap ? itemName(cap[0]) : ''))}"><span>${t.shAuto}</span><span class="cc-switch"><i></i></span></button>${shinyAuto && catchState ? sub(EAT[catchState.k](esc(itemName(catchState.key)), catchState.n)) : ''}`;
    const pickBtn = `<button class="cc-line cc-tog${shinyAutoPick ? ' cc-on' : ''}" data-act="shautopick" aria-pressed="${shinyAutoPick}" title="${esc(t.shAutoPickTip(LAND_AHEAD))}"><span>${t.shAutoPick}</span><span class="cc-switch"><i></i></span></button>`;
    const switches = `<div class="cc-sec">${autoBtn}${pickBtn}${eat}</div>`;
    const targets = `<div class="cc-sec"><div class="cc-label"><span>${t.shTargets}</span></div>${chips ? `<div class="cc-chips">${chips}</div>` : `<div class="cc-empty">${t.shNoTargets}</div>`}</div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching by default, or all. Above
    // it, the shinies to pick for: the next one, then the others in the list ahead, those only a shiny berry makes shiny
    // while one is in the bag. A pick for one of those has steering eat a berry for it.
    let where = '', ln = null;
    try { normChoice(); ln = landNext(); } catch {}
    if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of f.ahead) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      for (const h of f.away) more.set(h.n, { n: h.n, mult: 1, berry: null });
      const turns = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)].slice(0, SHINY_TURNS);
      const sel = turns.find((x) => x.n === shinyOptN) || turns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], worth: 0, all: 0, pick: null };
      try { r = shinyRows(wn, sel.mult, shinyOptAll); } catch {}
      const pages = Math.ceil(r.rows.length / SHINY_REC);
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const rows = r.rows.slice(shinyOptPage * SHINY_REC, (shinyOptPage + 1) * SHINY_REC).map((o) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        const place = o.stay != null ? t.shThisRun(o.stay + 1) : `${esc(placeName(o.ch))} · ${esc(tr(o.step.name || ''))} · ${t.shFresh(o.from + 1, o.to + 1)}${d >= o.from && d <= o.to ? ` · <span class="cc-okc">${t.shFreshNow}</span>` : ''}`;
        const rec = o.rec ? `<small class="cc-okc" title="${esc(t.shRecSrc)}">${esc(t.shOptRec(o.rec.rank, lineDepth(o.rec.target) > lineDepth(o.id) ? rawName(o.rec.target) : ''))}</small>` : '';
        const note = rec + (o.ok ? '' : o.eat ? `<small class="cc-okc">${t.shCatchEat(esc(itemName(o.berry)))}</small>` : `<small class="cc-warn">${t.shCatchBerry(esc(itemName(o.berry)))}</small>`) + (shinyOwned(o.id) ? `<small class="cc-dim">${t.shOwned}</small>` : '');
        return `<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 30, 26, true)}</span><span class="cc-qn"><b>${nameOf(o.id)}${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''} <span class="cc-dim">${pctText(o.p)}</span></b><small class="cc-wrap">${place}${o.places > 1 ? ` · ${t.shMorePlaces(o.places - 1)}` : ''}</small>${note}</span><button class="cc-radd cc-pick${on ? ' cc-in' : ''}" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}" title="${label}"><span>${label}</span></button></li>`;
      }).join('');
      const pager = pages > 1 ? `<div class="cc-dexpages"><button class="cc-radd" data-shopt-page="-1"${shinyOptPage ? '' : ' disabled'}>${t.dexPrev}</button><span>${t.dexPage(shinyOptPage + 1, pages)}</span><button class="cc-radd" data-shopt-page="1"${shinyOptPage < pages - 1 ? '' : ' disabled'}>${t.dexNext}</button></div>` : '';
      // Each target this battle cannot be anywhere in reach, by why, so steering cannot land it this time
      const why = new Map();
      if (chosen == null) {
        for (const id of shinyPicks) {
          const o = r.opts.find((x) => x.id === id);
          if (o?.reach && (o.ok || o.berry)) continue;
          let k = o ? (o.reach ? 'ball' : 'late') : 'none';
          if (!o) { try { k = shinyMiss(id, wn, sel.mult); } catch {} }
          why.set(k, [...(why.get(k) || []), rawName(id)]);
        }
      }
      const MISS = { draw: t.shMissDraw, rate: t.shMissRate, roam: t.shMissRoam, none: t.shMissNone, ball: t.shMissBall, late: t.shMissLate };
      const missLine = [...why].map(([k, names]) => `<div class="cc-preview-meta">${esc(MISS[k](wn, names))}</div>`).join('');
      const unpick = chosen != null && !r.rows.some((o) => o.base === r.pick) ? ` <button class="cc-radd" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>` : '';
      const pick = chosen == null ? '' : sub(esc((choiceAt(wn).auto ? t.shChoiceAuto : t.shChoiceOn)(rawName(chosen))) + unpick) + (shinyAuto ? sel.berry ? sub(esc(t.shPickEat(itemName(sel.berry)))) : '' : sub(esc(t.shChoiceOff), ' cc-warn'));
      const awayAt = shinyElsewhere(wn, sel.mult);
      const label = (r.all ? t.shCanBe(wn) : t.shCanBeNone(wn)) + (sel.berry ? t.shWhenBerry(esc(itemName(sel.berry))) : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      const turnTip = (x) => { const a = shinyElsewhere(x.n, x.mult); return x.berry ? t.shOnlyBerry(itemName(x.berry)) : a ? t.shOnlyIn(a.map(regionName)) : ''; };
      const turnSeg = turns.length > 1 ? `<div class="cc-seg cc-wide cc-turns">${turns.map((x) => `<button data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}">#${x.n}${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}${choiceFor(x.n) ? ' ✓' : ''}</button>`).join('')}</div>` : '';
      const seg = r.all ? `<div class="cc-seg cc-wide">${[[false, t.shOptWorth(r.worth)], [true, t.shOptAll(r.all)]].map(([v, l]) => `<button data-shopt-view="${v ? 'all' : 'worth'}"${v === shinyOptAll ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>` : '';
      const body = r.rows.length ? `<ol class="cc-q">${rows}</ol>${pager}` : r.all ? `<div class="cc-empty">${t.shOptNoWorth(r.all)}</div>` : '';
      where = `<div class="cc-sec"><div class="cc-label"><span>${label}</span></div>${turnSeg}${seg}${pick}${missLine}${body}</div>`;
    }
    return card + `<div class="cc-sec">${head}</div>` + seq + switches + where + targets;
  }

  // Game Corner, read only: nothing here spins or launches. Slots: every bet's next 777 and BAR. Pachinko: the items the
  // middle hole gives next.
  const num = (n) => Math.round(n).toLocaleString('en-US');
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
      const f = slotForecast(slotKey(m)), afford = Math.floor(money / (bet * m)), won = f.small ? `<i>+${num(f.small.pay * m)}</i>` : '';
      cards.push(`<div class="cc-bet${afford ? '' : ' cc-poor'}"><div class="cc-bet-h"><b>×${m}</b><span>${t.slCost(num(bet * m))}</span></div>
${jack(L7, f.seven, afford)}${jack(LBAR, f.bar, afford)}${jack(f.small ? three(f.small.kind, 18) : LSM, f.small, afford, won)}<div class="cc-bet-f">${t.slAfford(num(afford))}</div></div>`);
      rows.push(`<tr${afford ? '' : ' class="cc-poor"'}><th>×${m}</th>${cell(f.seven, afford)}${cell(f.bar, afford)}${cell(f.small, afford, won, f.small ? three(f.small.kind, 14) : '')}<td>${num(afford)}</td></tr>`);
    }
    const table = `<table class="cc-btab" title="${esc(t.slReach)}"><thead><tr><th></th><th>${L7}</th><th>${LBAR}</th><th>${LSM}</th><th>${t.slAffordH}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${t.slWallet(num(money), num(coins))}</span><span class="cc-btab-cost">${t.slTabCost(num(bet))}</span></div><div class="cc-bets" title="${esc(t.slReach)}">${cards.join('')}</div>${table}</div>`;
  }
  function pachiHTML() {
    const t = T(), f = pachiForecast();
    const name = (b) => (b.id ? itemName(b.id) : t.pcStone);
    const icon = (b) => (b.id ? `<img src="${esc(itemSrc(b.id))}" width="24" height="24" alt="">` : '');
    const top = f.top.length ? f.top.map((b) => `<div class="cc-kv"><span>${t.pcAt(b.at)}</span><b>${icon(b)}${esc(name(b))}</b></div>`).join('')
      : `<div class="cc-empty">${t.pcNoTop(PACHI_SCAN)}</div>`;
    const cells = f.next.map((b) => `<span class="cc-cell${b.top ? ' cc-top' : b.stone ? ' cc-stone' : ''}" title="${esc(`${t.pcAt(b.at)} · ${name(b)}`)}">${icon(b)}<small>${b.at}</small></span>`).join('');
    return `<div class="cc-sec"><div class="cc-label" title="${esc(t.pcTip)}"><span>${t.pcTop}</span><span>${t.pcCounts(num(f.shots), num(f.boxes))}</span></div>${top}</div>
<div class="cc-sec"><div class="cc-label"><span>${t.pcNext(f.next.length)}</span></div><div class="cc-grid">${cells}</div></div>`;
  }
  function casinoHTML() {
    const t = T();
    const seg = `<div class="cc-seg cc-wide">${[['slots', t.csSlots], ['pachi', t.csPachi]].map(([k, l]) => `<button data-casino="${k}"${k === casinoView ? ' class="cc-sel"' : ''}>${l}</button>`).join('')}</div>`;
    let html;
    try { html = casinoView === 'pachi' ? pachiHTML() : slotHTML(); } catch { html = `<div class="cc-sec cc-empty">${t.previewUnknown}</div>`; }
    return seg + html;
  }

  // Eggs: the incubator, the next egg and the next shiny egg, the next 20, and how the server's results compared
  function eggHTML() {
    const t = T(), v = eggView();
    if (!v) return `<div class="cc-sec"><div class="cc-empty">${t.eggNoSave}</div></div>`;
    const hm = (ms) => { const m = Math.ceil(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
    const card = (title, meta, body) => `<div class="cc-sec"><div class="cc-label"><span>${title}</span><span>${meta}</span></div>${body}</div>`;
    const row = (sprite, name, line, tail = '') => `<li class="cc-qi cc-ri"><span class="cc-sp">${sprite}</span><span class="cc-qn"><b>${name}</b><small>${line}</small></span>${tail}</li>`;
    const kv = (key, value) => `<div class="cc-kv"><span>${key}</span><b>${value}</b></div>`;
    // Unlinked games settle shiny locally (solid); a linked game's marks are guesses until the server answers
    const shinyPill = (settled) => `<span class="cc-pill ${settled ? 'cc-shiny' : 'cc-gold'}">${settled ? t.eggShiny : t.eggMaybe}</span>`;
    const lays = (e) => row(spr(e.species, 30, 26, e.shiny === true), nameOf(e.species), t.eggFrom(nameOf(e.parent)) + (e.toGo ? ` · ${t.eggToGo(e.toGo)}` : ''),
      e.shiny === true && !e.toGo ? shinyPill(!v.linked) : '');
    let h = v.predOff ? `<div class="cc-note">${t.eggPredOff}</div>` : v.linked ? `<div class="cc-note">${t.eggLinked}</div>` : '';

    const inc = v.incubator.map((e) => {
      const tag = e.shiny === true ? shinyPill(true) : e.shiny === false ? '' : e.guess ? shinyPill(false) : `<span class="cc-pill">${t.eggPending}</span>`;
      const line = `${e.k === null ? '' : `#${e.k} · `}${e.ready ? `<span class="cc-okc">${t.eggReady}</span>` : hm(e.left)}`;
      return `<li class="cc-qi cc-ri"><span class="cc-sp">${spr(e.id, 30, 26, e.shiny === true)}</span><span class="cc-qn"><b>${nameOf(e.id)}</b><small>${line}</small>${
        e.ready ? '' : `<div class="cc-bar"><i style="width:${e.pct}%"></i></div>`}</span>${tag}</li>`;
    }).join('');
    h += card(t.eggInc, v.incubator.length || '', inc ? `<ol class="cc-q">${inc}</ol>` : `<div class="cc-empty">${t.eggIncEmpty}</div>`);

    if (!v.nextEgg) h += card(t.eggNext, '', `<div class="cc-empty">${t.eggNoParent}</div>`);
    else {
      h += card(t.eggNext, v.charges ? t.eggBerry(v.charges) : '', `<div class="cc-big">#${v.nextEgg.k}</div><ol class="cc-q">${lays(v.nextEgg)}</ol>`);
      if (v.nextShiny) h += card(v.nextEgg.shiny ? t.eggAfterShiny : t.eggNextShiny, '',
        `<div class="cc-big">#${v.nextShiny.k}</div><ol class="cc-q">${lays({ ...v.nextShiny, shiny: true })}</ol>`);
      else if (v.nextShiny === false) h += card(t.eggNextShiny, '', `<div class="cc-empty">${t.eggNone}</div>`);
      const cells = v.upcoming.map((e) => {
        const tip = esc(`#${e.k} · ${rawName(e.parent)} → ${rawName(e.species)}`);
        return `<span class="cc-cell${e.shiny ? ' cc-shiny' : ''}" title="${tip}">${spr(e.species, 26, 22, !!e.shiny)}</span>`;
      }).join('');
      const shinies = v.upcoming.filter((e) => e.shiny).length;
      h += card(t.eggUpcoming(v.upcoming.length), v.predOff ? '' : t.eggShinyCount(shinies), `<div class="cc-grid">${cells}</div>`);
    }

    const r = v.record;
    let rec = v.hatched ? kv(t.eggHatched, v.hatched) : '';
    if (r.n) {
      rec += kv(t.eggServer, r.mismatches.length ? `<span class="cc-warn">${t.eggMatchOf(r.matches, r.n)}</span>` : t.eggMatchOf(r.matches, r.n));
      rec += kv(t.eggShinyPair, `${r.predShiny}/${r.shiny}`);
    }
    if (r.local) rec += kv(t.eggLocal, t.eggMatchOf(r.localOk, r.local));
    if (r.mismatches.length) rec += `<ol class="cc-q">${r.mismatches.slice(-5).reverse().map((m) =>
      row(spr(m.id, 30, 26, m.s), m.id ? nameOf(m.id) : '?', `#${m.k} · ${t.eggMiss(m.p, m.s)}`)).join('')}</ol>`;
    h += card(t.eggRecord, '', rec || `<div class="cc-empty">${t.eggRecNone}</div>`);
    return h;
  }

  let lastHtml = '';
  function render(force) {
    if (off) return;
    if (!panel) return;
    const t = T();
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.l === lang));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('cc-sel', b.dataset.tab === tab));
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(tab); });
    if (qauto) els.autoRow.hidden = els.itemRow.hidden = els.stepRow.hidden = true;
    if (tab === 'dex') dexControls();
    searchEl.placeholder = tab === 'shiny' ? t.shSearch : t.qSearch;
    els.extra.style.opacity = auto || qauto || itemAuto || stepAuto ? '1' : '.5';
    const fresh = notice && Date.now() - noticeAt < 20000;
    const stat = (fresh && notice) || status || (replays ? t.restarted(replays) : '');
    statEl.textContent = stat;
    statEl.title = stat;   // one line in the footer; the full text on hover
    statEl.classList.toggle('cc-gold', !!fresh);
    statEl.hidden = !stat;
    syncControls();
    els.foot.hidden = [...els.foot.children].every((c) => c.hidden);
    if (!panel.classList.contains('cc-open') || dragging != null) return;
    if (!nameDict[lang]) loadNames(lang).then(() => { if (nameDict[lang]) render(true); });

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else html = tab === 'queue' ? queueHTML() : tab === 'dex' ? dexHTML() : tab === 'roam' ? roamHTML() : tab === 'shiny' ? shinyHTML()
      : tab === 'eggs' ? eggHTML() : tab === 'slots' ? casinoHTML() : chapterHTML();
    if (force || html !== lastHtml) { body.innerHTML = html; lastHtml = html; hydrate(body); }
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
