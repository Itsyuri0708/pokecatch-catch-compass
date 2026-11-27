<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="Poké Ball">

# Catch Compass

**See what you can catch right now, queue what you want, and let the replays run themselves.**

A chapter and catch-queue helper userscript for [Poke'Catch](https://pokecatch-online.app/).

**English** · [简体中文](README.zh-CN.md)

<br>

[![Install Catch Compass](https://img.shields.io/badge/Install-Catch%20Compass-f4c430?style=for-the-badge&logo=tampermonkey&logoColor=f4c430&labelColor=1c2030)](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-supported-45c4d9?style=flat-square)
![Violentmonkey](https://img.shields.io/badge/Violentmonkey-supported-45c4d9?style=flat-square)
![Automation](https://img.shields.io/badge/automation-opt--in-8b7be8?style=flat-square)
[![License](https://img.shields.io/github/license/SeaL773/pokecatch-catch-compass?style=flat-square&color=6b7594)](LICENSE)

<br>

<img src="docs/chapter-en.png" width="340" alt="Chapter tab: species catchable in Boulder Badge, Pikachu and Bulbasaur targeted, route with the replay point">
&nbsp;
<img src="docs/queue-en.png" width="340" alt="Queue tab: Pikachu being hunted, Weedle catchable now, Oddish needs night, Abra not unlocked, Squirtle caught">

<sub>Left: Pikachu and Bulbasaur targeted, the run replays after step 14. Right: the queue hunting Pikachu.</sub>

</div>

---

## Install

1. Get a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Click **[Install Catch Compass](https://raw.githubusercontent.com/SeaL773/pokecatch-catch-compass/main/pokecatch-catch-compass.user.js)** and confirm in the page your manager opens.
3. Open [Poke'Catch](https://pokecatch-online.app/). A Poké Ball button appears in the bottom-right corner.

Updates arrive automatically through your manager. The button sits right next to [Egg Stargazing](https://github.com/SeaL773/pokecatch-egg-stargazing)'s, and whichever panel you used last stays on top.

> [!TIP]
> On Chrome or Edge, if nothing happens after installing, open the extension's details page and turn on **Allow User Scripts**.

## Chapter tab

Everything the current chapter can give you, checked against the time of day and the weather right now.

| Part | Shows |
| --- | --- |
| **Header** | Chapter name, current step, time of day, and the weather at this step. |
| **Species grid** | Every Pokémon the chapter spawns right now. A green dot means it is not in your Pokédex yet; faded ones are already caught. |
| **Second row** | Pokémon that need another time of day or weather, with the condition as an icon. |
| **Route** | Every step of this run. Grey steps can spawn something, gold steps can spawn a target, the outlined step is where you are, and the green underline marks the replay point. |

Click a Pokémon to make it a target and click it again to drop it. The line under the route says how many steps are left until the last target.

## Queue tab

A priority list of Pokémon you want, across every chapter you have unlocked.

- **Add** by searching a name or Pokédex number (Enter adds the first match), or with **+ Add to queue** on any Pokédex card.
- **Reorder** by dragging the ⋮⋮ handle. The top of the list goes first.
- **Remove** with ✕, or clear every caught one at once with **Clear caught**.

| Row says | Meaning |
| --- | --- |
| **▶ Chapter** in gold | Being hunted right now. |
| **Chapter** in green | Catchable there right now. |
| 🌙 **Chapter** | Spawns there, but only at that time of day or weather. |
| **—** | Not in any chapter you have unlocked. |
| **✓** | Caught. |

## Automation

Both switches are off until you turn them on.

| Switch | What it does |
| --- | --- |
| **Replay the chapter after the targets** | Once the run passes the last step with a target, replays the chapter. Turns itself off when a target is caught, and pauses if several runs in a row had no target in them. |
| **Hunt the queue automatically** | Works down the queue: goes to the best chapter for the first Pokémon that can be caught right now, replays there until it is caught, then moves on. With nothing catchable, it heads back to your newest chapter to keep progressing. |

```mermaid
flowchart TD
  Q[Walk the queue from the top] --> F{Uncaught and catchable<br>right now somewhere?}
  F -->|yes| G[Go to the best chapter for it]
  G --> R[Play to the last step with a target<br>plus a few extra steps]
  R --> P[Replay the chapter]
  P --> C{Caught?}
  C -->|no| R
  C -->|yes| Q
  F -->|nothing| N[Head back to the newest chapter]
```

- **Keep going for N–M more steps** plays a random number of extra steps after the last target, rolled again every run.
- It stays in the current chapter unless another one gives the target more than twice as often.
- It never pulls you off your newest chapter mid-run. Switching chapters resets the run, so it finishes the run first.
- A chapter that keeps giving runs without the target is skipped for 10 minutes.
- Every move waits 1.5 to 4 seconds and only happens on the Adventure screen.
- The queue needs the game's own **auto capture** turned on; the panel tells you when it is off.

When a target is caught you get a banner at the top of the page, and a ★ in the tab title if the tab is in the background.

## How it works

At boot, Poke'Catch gathers its modules into one object and freezes it with `Object.freeze`. Catch Compass runs before the game, keeps a reference to that object as it goes by, and puts the native `Object.freeze` straight back.

From there it asks the game itself: its encounter tables for what each step spawns, its clock for the time of day, and its weather system for each step's weather. So the panel shows what the game would actually roll, not a copy of the tables that goes stale. Automatic moves call the game's own chapter switch and replay, the same as pressing the buttons.

## Privacy

- **No direct save edits.** It only reads the running game's state. The one thing it changes is which chapter you play, through the game's own chapter switch and replay.
- **Own keys only.** Settings and the queue live under `cc-*` keys. Pokémon names are cached under `eggq-names-*`, shared with Egg Stargazing.
- **No third parties.** Pokémon names come from the game's own language files on the same site. No analytics, no external requests.
- **Scoped.** `@grant none`, and it only runs on `pokecatch-online.app` and `pokecatch-online.pages.dev`.

## Notes

- Events, leagues, the tower and legend zones are not tracked.
- If the panel says it could not attach to the game, reload the page. The script has to load before the game does.
- It relies on the game's internals. If an update breaks it, please [open an issue](https://github.com/SeaL773/pokecatch-catch-compass/issues).

## License

[MIT](LICENSE) © 2026 [SeaL773](https://github.com/SeaL773)

---

<div align="center">
<sub>Made by <a href="https://github.com/SeaL773">SeaL773</a>. Not affiliated with Poke'Catch, Nintendo, Game Freak, or The Pokémon Company.</sub>
</div>
