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
3. 安装后打开或刷新 [Poke'Catch](https://pokecatch-online.app/)。游戏构建受支持时，右下角会出现一个精灵球按钮。

之后的更新由管理器自动拉取。按钮就在[孵蛋观星](https://github.com/SeaL773/pokecatch-egg-stargazing)按钮的旁边，两个面板谁最后用过谁在上面。

> [!TIP]
> Chrome 或 Edge 装完没反应的话，打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。

## 面板内容

| 区域 | 显示 |
| --- | --- |
| **章节** | 当前所在的章节、第几步、现在的时段，以及这一步的天气。 |
| **现在能抓** | 本章现在会刷出的所有宝可梦。带绿点的是在本地区还没抓到的，变淡的已经抓到了。要换时段或天气才出现的放在第二排，条件用图标标出。 |
| **路线** | 本轮的每一步，以及离最后一个目标还有几步。 |
| **队列** | 想抓的宝可梦优先级清单，以及每一只现在能在哪里抓到。 |

在 **本章** 页点一下宝可梦设为目标，再点一次取消。往 **队列** 里加宝可梦可以搜名字或图鉴编号，也可以在任意图鉴卡片上点 **＋ 加入队列**（再点一次移出）。拖动 ⋮⋮ 把手调整顺序，排在上面的先抓。每个地区有自己的图鉴，所以加进队列的宝可梦属于加入时所在的地区，队列不会跨地区去抓。

## 怎么看面板

| 标记 | 位置 | 意思 |
| --- | :---: | --- |
| ![目标](https://img.shields.io/badge/%E7%9B%AE%E6%A0%87-f4c430?style=flat-square) | 路线 | 这一步能刷出目标。 |
| ![能抓](https://img.shields.io/badge/%E8%83%BD%E6%8A%93-333a52?style=flat-square) | 路线 | 这一步能刷出宝可梦，但没有目标。 |
| ![重玩点](https://img.shields.io/badge/%E9%87%8D%E7%8E%A9%E7%82%B9-4cc96a?style=flat-square) | 路线 | 打完这一步就重玩本章。 |
| **▶ 章节名** | 队列 | 正在抓。 |
| 绿色 **章节名** | 队列 | 现在在那一章能抓到。 |
| 时段或天气图标 + **章节名** | 队列 | 那一章会出，但要在对应的时段或天气。 |
| **—** | 队列 | 本地区已解锁的章节里都没有。 |
| **地区名** | 队列 | 属于别的地区，等你回到那个地区再抓。 |
| **✓** | 队列 | 已经抓到。 |

## 自动操作

两个开关默认都是关的，要你自己打开。已保存的开关设置会保留，但构建检查拒绝当前页面时，不会启动自动操作。

| 开关 | 作用 |
| --- | --- |
| **过了目标自动重玩本章** | 本轮走过最后一个有目标的步之后，自动重玩本章。抓到目标就自己关掉；连续几轮路线里都没有目标时会暂停。 |
| **按队列自动抓** | 去最适合抓队列里第一只「现在能抓」的宝可梦的章节，在那里反复重玩直到抓到，再换下一只。队列里没有能抓的，就回最新的章节继续推图。 |

每次操作前等 1.5 到 4 秒，只在冒险界面里进行，并且会在最后一个目标之后再随机多打 **N–M** 步。队列模式下，除非别的章节遇到目标的概率是这一章的两倍以上，否则留在当前章节；不会在最新章节打到一半时把你拉走；需要打开游戏自己的 **自动捕捉**。抓到目标时页面顶部会弹出提示；如果标签页在后台，标题前面会加上 ★。

**后台标签页：** 标签页切到后台时游戏会暂停，等你回来再把这段时间补算出来，所以没法在正确的步数重玩。如果你切走时正在旧章节里抓，按图索骥会把游戏自己的章节循环（地图上的 ↻）指向这一章，等补算跑完再把你原来的循环设置换回去。

## 原理

**构建检查（自 v2.3.3 起）：** 按图索骥只在顶层页面、于 `document-start` 启动，用 `MutationObserver` 等待新插入的外部主脚本，最多等 3 分钟。如果游戏自己的脚本预加载列表已显示是别的主脚本或构建，会立即停用。没有游戏启动脚本的页面（如隐私页）会静默跳过。只有已核验的游戏 v0.5.191 才会放行：`window.BUILD === 'aca998a5ea'`，且主脚本为 `https://pokecatch-online.app/bundle/app.355cbfe644.js`，不带查询参数或仅带 `?r=aca998a5ea`。两项匹配前，不创建插件全局变量、不读写存储、不包装浏览器函数，也不启动界面或自动操作。启动时主脚本已存在（注入过晚）、构建或 URL 未知或不匹配、构建标识缺失、等待超时，都会保持停用，只在控制台输出中英双语警告，不在游戏内提示。不联网查版本、不缓存版本，也没有手动绕过开关。

检查通过后，按图索骥才会等待 Poke'Catch 把所有模块收进一个对象并用 `Object.freeze` 冻结。它通过一个保持引用稳定的代理转发调用，只保留模块表的只读引用，之后不再恢复或替换这个函数。再使用游戏自己的遇敌表、时钟和天气系统。自动操作调用的是游戏自己的换章节和重玩功能，和你手动按按钮一样。按钮、面板和捕捉提示都挂在游戏的 `#app` 容器内。

**规划技巧：** 解锁新章节时，把里面还没抓到的宝可梦全部加进队列，再打开 **按队列自动抓**。它会把清单一只只抓完，然后自己回去继续推图。

## 隐私

- **不直接改存档。** 只读取运行中的游戏状态。会改变的东西都走游戏自己的功能：你在打哪一章；以及标签页在后台时的章节循环，回来后会换回去。
- **只用自己的键。** 设置和队列存在 `cc-*` 键下。宝可梦名字缓存在 `eggq-names-*` 下，和孵蛋观星共用。
- **不连第三方。** 宝可梦名字取自游戏站点自己的语言包。没有统计，没有外部请求。
- **范围受限。** `@grant none`，只在 `pokecatch-online.app` 和 `pokecatch-online.pages.dev` 上运行。

## 说明

- 活动、联盟、塔和传说区域里不计算。
- 游戏更新后按钮和面板不见了？未知构建会主动停用，需等适配新版游戏的按图索骥更新。仍使用上方原有安装链接，管理器会从同一地址获取更新。如果在游戏加载后才安装或注入脚本，请刷新，让脚本先于游戏主脚本启动。拒绝原因会以中英双语显示在浏览器控制台，游戏内不会出现警告。
- 它依赖游戏的内部结构。如果受支持的构建刷新后仍不能用，请[提 issue](https://github.com/SeaL773/pokecatch-catch-compass/issues)。
- 检查只核对构建标识和脚本 URL／哈希元数据，不对实际执行的响应内容做密码学校验。如果服务器改写内容却保留相同文件名和 `BUILD`，就无法识别。游戏可能记录浏览器修改和扩展；这不保证脚本不可被检测。脚本不会修改游戏的检查逻辑或清理已有记录。

## 许可证

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>作者 <a href="https://github.com/SeaL773">SeaL773</a>。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。</sub>
</div>
