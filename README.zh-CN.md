<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="精灵球">

# 按图索骥

**本章现在能抓什么一目了然；想要的宝可梦排进队列，重玩交给它。**

[Poke'Catch](https://pokecatch-online.app/) 章节与捕捉队列助手油猴脚本。

[English](README.md) · **简体中文**

<br>

[![安装按图索骥](https://img.shields.io/badge/%E5%AE%89%E8%A3%85-%E6%8C%89%E5%9B%BE%E7%B4%A2%E9%AA%A5-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![自动操作需手动开启](https://img.shields.io/badge/%E8%87%AA%E5%8A%A8%E6%93%8D%E4%BD%9C-%E9%9C%80%E6%89%8B%E5%8A%A8%E5%BC%80%E5%90%AF-8b7be8?style=flat-square)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

<br>

<img src="docs/chapter-zh.png" width="340" alt="本章页：灰色徽章现在能抓的宝可梦，皮卡丘和妙蛙种子设为目标，路线上标出重玩点">
&nbsp;
<img src="docs/queue-zh.png" width="340" alt="队列页：正在抓皮卡丘，大针蜂现在能抓，走路草要晚上，凯西还没解锁，杰尼龟已抓到">

<sub>左：皮卡丘和妙蛙种子设为目标，本轮在第 16 步之后重玩。右：队列正在抓皮卡丘。</sub>

</div>

---

## 安装

1. 先装一个油猴管理器：[Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 点击 **[安装按图索骥](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)**，在管理器弹出的页面里确认安装。
3. 打开 [Poke'Catch](https://pokecatch-online.app/)，右下角会出现一个精灵球按钮。

之后的更新由管理器自动拉取。按钮就在[孵蛋观星](https://github.com/SeaL773/pokecatch-egg-stargazing)按钮的旁边，两个面板谁最后用过谁在上面。

> [!TIP]
> Chrome 或 Edge 装完没反应的话，打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。

## 本章页

本章能给你的所有宝可梦，按现在的时间和天气核对过。

| 区域 | 显示 |
| --- | --- |
| **标题栏** | 章节名、当前第几步、现在的时段，以及这一步的天气。 |
| **宝可梦格子** | 本章现在会刷出的所有宝可梦。带绿点的还没收录进图鉴，变淡的已经抓到了。 |
| **第二排** | 要换时段或天气才会出现的宝可梦，条件用图标标在右下角。 |
| **路线** | 本轮的每一步。灰色的步能刷出宝可梦，金色的步能刷出目标，带框的是当前所在的步，绿色下划线是重玩点。 |

点一下宝可梦设为目标，再点一次取消。路线下面那行会告诉你离最后一个目标还有几步。

## 队列页

一张想抓的宝可梦优先级清单，覆盖你已解锁的所有章节。

- **加入**：搜名字或图鉴编号（回车加入第一个结果），或者在任意图鉴卡片上点 **＋ 加入队列**。
- **排序**：拖动 ⋮⋮ 把手，排在上面的先抓。
- **移除**：点 ✕；抓到的可以用 **清掉已抓到的** 一次清空。

| 行里显示 | 意思 |
| --- | --- |
| 金色 **▶ 章节名** | 正在抓。 |
| 绿色 **章节名** | 现在在那一章能抓到。 |
| 🌙 **章节名** | 那一章会出，但要在对应的时段或天气。 |
| **—** | 已解锁的章节里都没有。 |
| **✓** | 已经抓到。 |

## 自动操作

两个开关默认都是关的，要你自己打开。

| 开关 | 作用 |
| --- | --- |
| **过了目标自动重玩本章** | 本轮走过最后一个有目标的步之后，自动重玩本章。抓到目标就自己关掉；连续几轮路线里都没有目标时会暂停。 |
| **按队列自动抓** | 按队列从上往下：去最适合抓第一只「现在能抓」的宝可梦的章节，在那里反复重玩直到抓到，再换下一只。队列里没有能抓的，就回最新的章节继续推图。 |

```mermaid
flowchart TD
  Q[从队列顶部往下看] --> F{有没抓到、而且<br>现在某处能抓的？}
  F -->|有| G[去最适合抓它的章节]
  G --> R[打到最后一个有目标的步<br>再多打几步]
  R --> P[重玩本章]
  P --> C{抓到了吗？}
  C -->|没有| R
  C -->|抓到了| Q
  F -->|都没有| N[回最新的章节推图]
```

- **目标之后再打 N–M 步**：最后一个目标之后再随机多打几步，每轮重新随机。
- 除非别的章节遇到目标的概率是这一章的两倍以上，否则留在当前章节。
- 不会在最新章节打到一半时把你拉走。换章节会让本轮从头开始，所以会先打完这一轮。
- 某个章节连续几轮都没刷出目标，会暂时跳过它 10 分钟。
- 每次操作前等 1.5 到 4 秒，而且只在冒险界面里进行。
- 队列需要打开游戏自己的 **自动捕捉**，没开的话面板会提示。

抓到目标时页面顶部会弹出提示；如果标签页在后台，标题前面会加上 ★。

## 原理

Poke'Catch 启动时会把所有模块收进一个对象，再用 `Object.freeze` 冻结。按图索骥比游戏先加载，在这个对象经过时留下引用，然后马上把原生的 `Object.freeze` 换回去。

之后它直接问游戏本身：每一步刷什么，查游戏的遇敌表；现在是什么时段，查游戏的时钟；每一步是什么天气，查游戏的天气系统。所以面板显示的就是游戏实际会刷出的结果，而不是一份会过时的抄本。自动操作调用的是游戏自己的换章节和重玩功能，和你手动按按钮一样。

## 隐私

- **不直接改存档。** 只读取运行中的游戏状态。它唯一会改变的是你在打哪一章，用的是游戏自己的换章节和重玩功能。
- **只用自己的键。** 设置和队列存在 `cc-*` 键下。宝可梦名字缓存在 `eggq-names-*` 下，和孵蛋观星共用。
- **不连第三方。** 宝可梦名字取自游戏站点自己的语言包。没有统计，没有外部请求。
- **范围受限。** `@grant none`，只在 `pokecatch-online.app` 和 `pokecatch-online.pages.dev` 上运行。

## 说明

- 活动、联盟、塔和传说区域里不计算。
- 面板提示「没接上游戏」时，刷新一下页面。脚本必须在游戏之前加载。
- 它依赖游戏的内部结构。如果游戏更新后不能用了，请[提 issue](https://github.com/SeaL773/pokecatch-catch-compass/issues)。

## 许可证

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>作者 <a href="https://github.com/SeaL773">SeaL773</a>。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。</sub>
</div>
