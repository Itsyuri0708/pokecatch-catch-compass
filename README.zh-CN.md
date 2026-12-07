<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="精灵球">

# PokeCatch 工具箱

**[Poke'Catch](https://pokecatch-online.app/) 的工具箱面板：自动重玩帮你抓，提前看到下一只野生异色、游戏城的结果和地下通道的奖励，每场对战前算好胜率。**

[English](README.md) · **简体中文**

<br>

[![安装 PokeCatch 工具箱](https://img.shields.io/badge/%E5%AE%89%E8%A3%85-PokeCatch%20%E5%B7%A5%E5%85%B7%E7%AE%B1-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-%E6%94%AF%E6%8C%81-45c4d9?style=flat-square)
![自动操作需手动开启](https://img.shields.io/badge/%E8%87%AA%E5%8A%A8%E6%93%8D%E4%BD%9C-%E9%9C%80%E6%89%8B%E5%8A%A8%E5%BC%80%E5%90%AF-8b7be8?style=flat-square)
[![版本](https://img.shields.io/github/v/release/SeaL773/pokecatch-catch-compass?style=flat-square&color=4cc96a&label=%E7%89%88%E6%9C%AC)](https://github.com/SeaL773/pokecatch-catch-compass/releases)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

</div>

## 功能一览

<table>
<tr>
<td width="33%" valign="top">
<img src="docs/chapter-zh.png" width="100%" alt="本章页：灰色徽章的路线上标出走路草和皮卡丘可能出现的步，下面本章宝可梦里这两只设为目标">
<p><b>本章</b><br>本章现在会刷出什么，路线上标出目标所在的步。设好目标，它会一直重玩到目标出现。</p>
</td>
<td width="33%" valign="top">
<img src="docs/queue-zh.png" width="100%" alt="追捕页：本轮路线标出皮卡丘所在的步，队列里有皮卡丘、小拳石和蚊香蝌蚪，各自写着在哪一章抓">
<p><b>追捕</b><br>捕捉队列：自动去最适合的章节，反复重玩到抓到为止。也列出游荡神兽。</p>
</td>
<td width="33%" valign="top">
<img src="docs/shiny-zh.png" width="100%" alt="异色页：第 2603 场异色能抓到哪些，上面可以切换后面几场异色，走路草、小拳石、鲤鱼王和蚊香蝌蚪各有一个选定按钮">
<p><b>异色</b><br>下一只野生异色，以及它能是哪些宝可梦。选定一只，<b>异色定位</b> 会让异色落在它身上，需要的果子也会到时吃。</p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/casino-zh.png" width="100%" alt="游戏城页：每个老虎机倍率一张卡片，写着每转的花费、距下一个 777、BAR 和小奖还有几转，以及钱够转几次">
<p><b>游戏城</b><br>每个倍率接下来的老虎机结果，以及弹珠台中间的洞接下来给什么。</p>
</td>
<td valign="top">
<img src="docs/mining-zh.png" width="100%" alt="地下页：今天的两个栏位，下面是派遣顺序：0 号从 2 号栏位进水晶通道，三只宝可梦的队伍和挖到第 109 层带回的奖励">
<p><b>地下</b><br>地下通道每次探险的奖励、每条通道的推荐队伍，以及派遣顺序。</p>
</td>
<td valign="top">
<img src="docs/battles-zh.png" width="100%" alt="对战页：小刚这一战当前队伍胜率 100%，已是最佳；阿渡这一战当前队伍胜率 0%，PC 里的最佳队伍胜率 100%，旁边有应用按钮">
<p><b>对战</b><br>传说、精英、联盟、道馆和团体战的胜率，以及 PC 里最好的队伍，一键应用。</p>
</td>
</tr>
</table>

面板里还有 **图鉴**：完整图鉴和每种宝可梦的获取途径；以及异色页里的 **孵蛋**：培育屋接下来的蛋，哪颗是异色。每个区块的 **?** 都有说明。

## 安装

1. 先装一个油猴管理器：[Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。手机上要用能装它的浏览器，比如安卓上的 Firefox。
2. 点击 **[安装 PokeCatch 工具箱](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)**，在管理器弹出的页面里确认。
3. 打开或刷新 [Poke'Catch](https://pokecatch-online.app/)，点右下角的红色工具箱按钮。按钮和面板（按住标题栏）都能拖动。

> [!TIP]
> Chrome 或 Edge 装完没反应的话，打开扩展的详情页，开启 **允许用户脚本**（Allow User Scripts）。

之后由管理器自动更新。**设置**（滑块按钮）里能看到当前版本，点 **检查更新** 马上检查。每个版本改了什么，见 [Releases](https://github.com/SeaL773/pokecatch-catch-compass/releases) 页面。

## 自动操作

在面板底部的模式栏里选一个模式之前，什么都不会自动进行。

| 模式 | 作用 |
| --- | --- |
| **关** | 不自动操作。 |
| **目标** | 本轮走过最后一个目标所在的步就重玩本章，直到抓到目标。 |
| **道具** | 走过本章最后一个道具点后重玩。 |
| **第 N 步** | 走过第 N 步后重玩本章。 |
| **队列** | 去最适合抓队列里第一只能抓的宝可梦的章节，反复重玩到抓到，再换下一只。 |

**异色** 页里：**异色定位** 帮你换章、重开，让下一只野生异色落在目标或你选定的那只上；**自动选定** 在你没选时替你选一只；**自动使用星桃果** 为只有果子生效才是异色的战斗按时吃一颗星桃果。

每次操作前随机等 1.5–4 秒，用的都是游戏自己的按钮。吃果子就是点游戏「消耗品」里的那颗果子。

## 须知

- **自动操作会留下记录。** 游戏同步的存档里记着每一轮、每件道具和每只捕获，捕获连同它的战斗编号。
- **可能显眼。** 重玩频率远高于手动时看得出来，随机等待也掩盖不了自动操作。异色定位会在同一场战斗附近反复重开章节。
- **看得到。** 脚本的钩子、面板和存储键，页面上的任何代码都看得到。
- **不作保证。** 服务器检查什么，在客户端看不到。这里的任何内容都不保证不会被检测或处罚。
- **服务器警告。** 服务器发来点名某个工具的警告时，脚本立即停止，恢复你的章节和联盟循环，移除面板，之后在这个浏览器里一直保持停用。请在管理器里卸载它。

## 隐私

- **不自己改存档。** 变化都走游戏自己的功能（换章节、进传说区域、章节循环、点果子），以及 **应用** 按钮：像游戏的选队界面一样设好队伍。
- **只给建议的地方只给建议。** 游戏城从不转动；地下从不派遣、召回或领取；对战在游戏沙盒里的存档副本上计算，不存档，也不发送任何东西。
- **只用自己的键。** 设置和队列存在 `cc-*` 下，另有几个和孵蛋观星共用的键。
- **网络。** 只访问游戏自己的文件，外加最多每 6 小时向 GitHub 查一次新版本（可在设置里关掉）。没有统计；`@grant none`。
- **只在核验过的构建上运行。** 游戏更新后会保持停用，直到发布适配的版本。

## 常见问题

- **游戏更新后按钮不见了：** 在管理器里检查更新，再刷新游戏。浏览器控制台会写明停用原因。
- **游戏开着时才装的：** 刷新一下，让脚本先于游戏启动。
- **原来装的是按图索骥：** 不用做任何事，更新时会自动改名，设置、目标和队列都保留。
- **原来装的是孵蛋观星：** 请卸载它，它的孵蛋记录会沿用到 **孵蛋**。
- 还有别的问题？请[提 issue](https://github.com/SeaL773/pokecatch-catch-compass/issues)。

## 许可证

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>作者 <a href="https://github.com/SeaL773">SeaL773</a>。与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。</sub>
</div>
