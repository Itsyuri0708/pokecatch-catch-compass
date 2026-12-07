<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="Poké Ball">

# PokeCatch Tools

**A toolbox panel for [Poke'Catch](https://pokecatch-online.app/): replays that hunt for you, the next wild shiny, the Game Corner's results, the Underground's loot, and your odds in every fight.**

**English** · [简体中文](README.zh-CN.md)

<br>

[![Install PokeCatch Tools](https://img.shields.io/badge/Install-PokeCatch%20Tools-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-supported-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-supported-45c4d9?style=flat-square)
![Automation](https://img.shields.io/badge/automation-opt--in-8b7be8?style=flat-square)
[![Release](https://img.shields.io/github/v/release/SeaL773/pokecatch-catch-compass?style=flat-square&color=4cc96a)](https://github.com/SeaL773/pokecatch-catch-compass/releases)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

</div>

## What's inside

<table>
<tr>
<td width="33%" valign="top">
<img src="docs/chapter-en.png" width="100%" alt="Chapter tab: the Boulder Badge route with the steps where Oddish and Pikachu can appear marked, and the Pokémon of the chapter with both targeted">
<p><b>Chapter</b><br>What this chapter spawns now, with your targets' steps marked on the route. Pick targets and it replays until one comes.</p>
</td>
<td width="33%" valign="top">
<img src="docs/queue-en.png" width="100%" alt="Hunt tab: the current run with Pikachu's step marked, and a queue of Pikachu, Geodude and Poliwag with the chapter each is caught in">
<p><b>Hunt</b><br>A catch queue that travels to the best chapter for each Pokémon and replays until it is caught. Roaming legendaries too.</p>
</td>
<td width="33%" valign="top">
<img src="docs/shiny-en.png" width="100%" alt="Shiny tab: what shiny battle 2603 can catch, with the next shiny battles to choose from and a Pick button on Oddish, Geodude, Magikarp and Poliwag">
<p><b>Shiny</b><br>The next wild shiny and what it can be. Pick one, and <b>Steer to shinies</b> lands the shiny on it, eating any berry it needs.</p>
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/casino-en.png" width="100%" alt="Casino tab: a card per slot bet with its cost per spin, the spins to the next 777, BAR and small win, and how many spins your money covers">
<p><b>Casino</b><br>The slot results of every bet ahead, and what the pachinko's middle hole gives next.</p>
</td>
<td valign="top">
<img src="docs/mining-en.png" width="100%" alt="Mining tab: today's bays, then the sending order with expedition 0 from Bay 2 into the Crystal tunnel, its team of three and the loot it brings down to floor 109">
<p><b>Mining</b><br>What each Underground expedition brings, the best teams for each tunnel, and the order to send them in.</p>
</td>
<td valign="top">
<img src="docs/battles-en.png" width="100%" alt="Battles tab: Brock already won 100% by the current team; against Lance the current team wins 0% and the best team from the PC 100%, with an Apply button">
<p><b>Battles</b><br>Your chance in legend, Elite, league, gym and raid fights, and the best team from your PC, applied in one click.</p>
</td>
</tr>
</table>

Also in the panel: **Dex**, the whole Pokédex with every way to get each species, and **Eggs** on the Shiny tab, the next daycare eggs and which ones are shiny. Each section's **?** explains it.

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/). On a phone, use a browser that runs one, such as Firefox for Android.
2. Click **[Install PokeCatch Tools](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)** and confirm.
3. Open or refresh [Poke'Catch](https://pokecatch-online.app/) and click the red toolbox button in the bottom-right corner. Drag the button, or the panel by its header, to move them.

> [!TIP]
> On Chrome or Edge, if nothing appears after installing, open the extension's details page and turn on **Allow User Scripts**.

Your manager keeps the script up to date. **Settings** (the sliders button) shows the version you run, and **Check now** looks for a new one at once. What changed in each version is on the [Releases](https://github.com/SeaL773/pokecatch-catch-compass/releases) page.

## Automation

Nothing runs on its own until you pick a mode in the bar at the bottom of the panel.

| Mode | What it does |
| --- | --- |
| **Off** | Nothing automatic. |
| **Targets** | Replays the chapter once the run is past your last target's step, until a target is caught. |
| **Items** | Replays the chapter after its last item step. |
| **Step N** | Replays the chapter after step N. |
| **Queue** | Goes to the best chapter for the first Pokémon in your queue it can catch, replays until it is caught, then takes the next. |

On the **Shiny** tab, **Steer to shinies** moves you so the next wild shiny lands on a target or the Pokémon you picked for it, **Pick for me** picks one when you have not, and **Eat a Starf Berry when it's time** eats a shiny berry in time for the battles only it makes shiny.

Every move waits a random 1.5–4 seconds and uses the game's own controls. Berries are eaten by tapping them in the game's Consumables box.

## Good to know

- **Automation leaves a trail.** The save the game syncs records every run, item and catch, each catch with its battle number.
- **It can stand out.** Replaying much faster than by hand is visible, and the random waits do not hide automation. Steering restarts chapters many times around one battle.
- **It can be seen.** The script's hook, panel and storage keys are visible to any code on the page.
- **No guarantees.** What the server checks is not visible from the client. Nothing here guarantees against detection or penalties.
- **Server warnings.** If the server sends a warning about a tool, the script stops at once, puts your chapter and League loops back, removes its panel and stays off in this browser from then on. Uninstall it in your manager.

## Privacy

- **No save edits of its own.** Changes go through the game's own controls (chapter switches, legend zone entry, the chapter loop, tapping a berry) and the **Apply** buttons, which set a team the way the game's team pickers do.
- **Advice only where it says so.** Casino never spins; Mining never sends, recalls or collects; fights are worked out on a copy of your save in the game's sandbox, which saves and sends nothing.
- **Own storage.** Settings and the queue live under `cc-*` keys, plus a few shared with Egg Stargazing.
- **Network.** Only the game's own files, and a check for new releases on GitHub at most every 6 hours (turn it off in Settings). No analytics; `@grant none`.
- **Checked builds only.** It runs only on the game build it has been checked against, and stays off after a game update until a compatible version is out.

## Troubleshooting

- **No button after a game update:** check for updates in your manager, then refresh the game. The browser console says why the script stopped.
- **Installed while the game was open:** refresh, so the script starts before the game.
- **Coming from Catch Compass:** nothing to do; the update renames it and keeps your settings, targets and queue.
- **Coming from Egg Stargazing:** uninstall it. Its egg records carry over to **Eggs**.
- Something else? [Open an issue](https://github.com/SeaL773/pokecatch-catch-compass/issues).

## License

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
